import { randomInt } from 'node:crypto'
import { assertConservation } from '@thodjod/game-engine'
import { DEFAULT_HAND_SIZE, type Entry, type Command, type RoomView } from '@thodjod/shared'
import {
  type Room,
  Refused,
  hash,
  join,
  execute,
  view,
  newRoom,
  tick,
  due,
  restoreAvatars,
  restoreGameTimes,
  normalizeTimer,
} from './room.js'
import type { Store } from './store.js'

export type Peer = {
  state: (value: RoomView) => void
  out: (reason: string) => void
  live: () => boolean
}
type SeatRef = { code: string; id: string }
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
// Share immutable snapshots, copying the containers that commands can edit.
function copyRoom({ draws, replays, replayDraft, ...room }: Room): Room {
  return {
    ...structuredClone(room),
    draws,
    replays: replays && { ...replays },
    replayDraft: replayDraft && { ...replayDraft, changes: replayDraft.changes.slice() },
  }
}
const makeCode = () =>
  Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('')

export class Tables {
  private rooms = new Map<string, Room>()
  private connections = new Map<Peer, SeatRef>()
  private queues = new Map<string, Promise<unknown>>()
  private scheduled = new Set<string>()
  constructor(
    private db: Pick<Store, 'save' | 'load'>,
    private ttl = 86400000,
    private clock = Date.now,
  ) {}
  private serial<T>(code: string, task: () => Promise<T>): Promise<T> {
    const run = (this.queues.get(code) ?? Promise.resolve()).then(task, task)
    this.queues.set(code, run)
    return run.finally(() => {
      if (this.queues.get(code) === run) this.queues.delete(code)
    })
  }
  async restore() {
    const now = this.clock()
    for (const room of await this.db.load()) {
      restoreAvatars(room)
      restoreGameTimes(room)
      room.reviewFrom ??= room.game?.turn ?? 1
      room.timer = normalizeTimer(room.timer)
      // Games saved before configurable deals always started with twelve.
      room.handSize ??= room.game ? 12 : DEFAULT_HAND_SIZE
      if (room.game) assertConservation(room.game)
      const empty = room.players.every((s) => s.offline !== null)
      if (empty && room.touched + this.ttl <= now) room.players = []
      else {
        // Honour elapsed auto timers if the active seat was online at shutdown.
        tick(room, now)
        for (const s of room.players) s.offline ??= now
        if (!empty) room.touched = now
      }
      await this.commit(room)
    }
  }
  private async commit(room: Room) {
    if (room.game) assertConservation(room.game)
    room.version++
    await this.db.save(room)
    if (!room.players.length) this.rooms.delete(room.code)
    else this.rooms.set(room.code, room)
  }
  private broadcast(room: Room) {
    for (const [peer, seat] of this.connections) {
      if (seat.code !== room.code) continue
      if (room.players.some((s) => s.id === seat.id)) peer.state(view(room, seat.id, this.clock()))
      else {
        this.connections.delete(peer)
        peer.out('Your seat has been removed.')
      }
    }
  }
  private async advance(room: Room, now: number) {
    if (!Object.values(due(room, now)).some(Boolean)) return room
    const next = copyRoom(room)
    if (tick(next, now)) {
      await this.commit(next)
      this.broadcast(next)
      return next
    }
    return room
  }
  enter(peer: Peer, entry: Entry) {
    let code = entry.type === 'create' ? makeCode() : entry.code
    while (entry.type === 'create' && (this.rooms.has(code) || this.queues.has(code)))
      code = makeCode()
    return this.serial(code, async () => {
      const now = this.clock()
      const current = entry.type === 'create' ? newRoom(code, now) : this.rooms.get(code)
      if (!current) throw new Refused('Room not found.')
      if (this.connections.has(peer) || !peer.live())
        throw new Refused('Already joined or offline.')
      const room = copyRoom(await this.advance(current, now))
      let id: string, token: string | undefined
      if (entry.type === 'resume') {
        const seat = room.players.find((s) => s.digest === hash(entry.token))
        if (!seat) throw new Refused('Seat unavailable.')
        seat.offline = null
        id = seat.id
        tick(room, now)
      } else {
        const added = join(room, entry.name, now)
        id = added.seat.id
        token = added.token
        tick(room, now)
      }
      room.touched = now
      await this.commit(room)
      this.connections.set(peer, { code, id })
      this.broadcast(room)
      return { code, token }
    })
  }
  async command(peer: Peer, c: Command) {
    const ref = this.connections.get(peer)
    if (!ref) throw new Refused('Join a room first.')
    return this.serial(ref.code, async () => {
      if (this.connections.get(peer) !== ref) throw new Refused('Seat unavailable.')
      const now = this.clock()
      const room = copyRoom(await this.advance(this.rooms.get(ref.code)!, now))
      execute(room, ref.id, c, now)
      room.touched = now
      await this.commit(room)
      if (c.action.type === 'leave') {
        for (const [other, s] of this.connections) {
          if (s.code === ref.code && s.id === ref.id) {
            this.connections.delete(other)
            if (other !== peer) other.out('You left the table.')
          }
        }
      }
      this.broadcast(room)
    })
  }
  replay(peer: Peer, turn: number) {
    const ref = this.connections.get(peer)
    const room = ref && this.rooms.get(ref.code)
    if (!ref || !room || !peer.live() || !room.players.some((p) => p.id === ref.id)) return null
    return room.replays?.[turn] ?? null
  }
  review(peer: Peer, player: string) {
    const ref = this.connections.get(peer)
    const room = ref && this.rooms.get(ref.code)
    const g = room?.game
    const allowed = (id: string) =>
      room?.players.some((p) => p.id === id) && (g?.active === null || g?.hands[id]?.length === 0)
    if (!ref || !room || !g || !peer.live() || !allowed(ref.id) || !allowed(player))
      throw new Refused('Review unavailable.')
    return { draws: room.draws?.[player] ?? [], from: room.reviewFrom ?? 1 }
  }
  async disconnect(peer: Peer) {
    const ref = this.connections.get(peer)
    if (!ref) return
    return this.serial(ref.code, async () => {
      if (!this.connections.delete(peer)) return
      if ([...this.connections.values()].some((s) => s.code === ref.code && s.id === ref.id)) return
      const now = this.clock()
      const room = copyRoom(await this.advance(this.rooms.get(ref.code)!, now))
      room.players.find((s) => s.id === ref.id)!.offline = now
      room.touched = now
      await this.commit(room)
      this.broadcast(room)
    })
  }
  async sweep() {
    const now = this.clock()
    const work = []
    for (const [code, r] of this.rooms) {
      if (this.scheduled.has(code)) continue
      const expires = r.touched + this.ttl <= now && r.players.every((s) => s.offline !== null)
      if (!expires && !Object.values(due(r, now)).some(Boolean)) continue
      this.scheduled.add(code)
      work.push(
        this.serial(code, async () => {
          const room = this.rooms.get(code)
          if (!room) return
          if (room.touched + this.ttl <= now && room.players.every((s) => s.offline !== null)) {
            await this.commit({ ...room, players: [] })
          } else await this.advance(room, now)
        }).finally(() => this.scheduled.delete(code)),
      )
    }
    await Promise.all(work)
  }
  async drain() {
    await Promise.allSettled(this.queues.values())
  }
}
