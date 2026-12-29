import { createHash, randomBytes, randomFillSync, randomUUID } from 'node:crypto'
import {
  startGame,
  apply,
  autoDraw,
  removePlayer,
  endGame,
  validBoard,
  type Game,
} from '@thodjod/game-engine'
import {
  avatars,
  TIME_EXTENSIONS,
  DEFAULT_HAND_SIZE,
  maxHandSize,
  MIN_HAND_SIZE,
  validHandSize,
  playerColors,
  type Avatar,
  type PlayerColor,
  type Command,
  type DrawSnapshot,
  type RoomView,
  type Timer,
  type TurnReplay,
} from '@thodjod/shared'
import { playedEntry } from './history.js'
import { recordTurn, type ReplayDraft } from './replay.js'

const colors = Object.values(playerColors)
const disconnectGrace = 60_000
export class Refused extends Error {}
function requireRule(test: unknown, message: string): asserts test {
  if (!test) throw new Refused(message)
}
export type Seat = {
  id: string
  name: string
  color: PlayerColor
  avatar: Avatar
  digest: string
  offline: number | null
}
export type Room = {
  code: string
  version: number
  host: string
  locked: boolean
  handSize: number
  players: Seat[]
  timer: Timer
  game: Game | null
  gameStartedAt?: number
  gameEndedAt?: number
  turnTotalsMs?: Record<string, number>
  extensionsLeft?: Record<string, number>
  deadline: number | null
  history: RoomView['history']
  replayDraft?: ReplayDraft
  replays?: Record<number, TurnReplay>
  draws?: Record<string, DrawSnapshot[]>
  drawnCards?: Record<string, Record<number, number>>
  reviewFrom?: number
  recent: string[]
  touched: number
}
export const hash = (token: string) => createHash('sha256').update(token).digest('hex')
const seed = () => randomFillSync(new Uint32Array(156))
export function newRoom(code: string, now: number): Room {
  return {
    code,
    version: 0,
    host: '',
    locked: false,
    handSize: DEFAULT_HAND_SIZE,
    players: [],
    timer: { seconds: 60, mode: 'off' },
    game: null,
    deadline: null,
    history: [],
    draws: {},
    reviewFrom: 1,
    recent: [],
    touched: now,
  }
}
export function normalizeTimer(timer: { seconds: number; mode: string }): Timer {
  const mode: Timer['mode'] =
    timer.mode === 'display' || timer.mode === 'warning'
      ? 'grace'
      : timer.mode === 'off' || timer.mode === 'grace' || timer.mode === 'auto'
        ? timer.mode
        : 'off'
  return { seconds: timer.seconds, mode }
}
type HistoryEntry = RoomView['history'][number]
function log(r: Room, at: number, entry: string | Omit<HistoryEntry, 'at'>) {
  r.history.push(typeof entry === 'string' ? { at, text: entry } : { at, ...entry })
  if (r.history.length > 120) {
    const expired = r.history.shift()!
    if (expired.replayTurn !== undefined && r.replays) delete r.replays[expired.replayTurn]
    if (expired.playerId && expired.turn !== undefined && r.drawnCards?.[expired.playerId]) {
      delete r.drawnCards[expired.playerId]![expired.turn]
      if (Object.keys(r.drawnCards[expired.playerId]!).length === 0) {
        delete r.drawnCards[expired.playerId]
      }
      if (Object.keys(r.drawnCards).length === 0) delete r.drawnCards
    }
  }
}
function unusedAvatar(room: Room) {
  return avatars.find((avatar) => !room.players.some((p) => p.avatar === avatar))!
}

export function restoreAvatars(room: Room) {
  for (const seat of room.players) seat.avatar ??= unusedAvatar(room)
}

export function restoreGameTimes(room: Room) {
  if (!room.game) return
  // Legacy history is capped. If the start rolled off, preserve the earliest
  // known in-game timestamp as a lower bound on elapsed time.
  const turnStart = room.game.startedAt
  room.gameStartedAt ??=
    room.history.find((entry) => entry.text === 'Game started')?.at ??
    Math.min(room.history[0]?.at ?? turnStart, turnStart)
  if (!room.game.active)
    room.gameEndedAt ??= room.history.find((entry) => entry.text === 'Game over')?.at ?? turnStart
}

export function join(r: Room, name: string, now: number) {
  requireRule(!r.game && !r.locked, 'This room is closed to new players.')
  requireRule(r.players.length < 8, 'This table is full.')
  requireRule(
    !r.players.some((p) => p.name.toLowerCase() === name.toLowerCase()),
    'That name is taken.',
  )
  const token = randomBytes(32).toString('hex')
  const color = colors.find((c) => !r.players.some((p) => p.color === c))!
  const seat: Seat = {
    name,
    color,
    avatar: unusedAvatar(r),
    id: randomUUID(),
    digest: hash(token),
    offline: null,
  }
  r.players.push(seat)
  r.host ||= seat.id
  log(r, now, name + ' joined')
  return { seat, token }
}
function transfer(r: Room, now: number, id?: string) {
  const next = r.players.find((p) => p.offline === null && (!id || p.id === id)) ?? r.players[0]
  r.host = next?.id ?? ''
  if (next) log(r, now, next.name + ' is now host')
}
function setTimer(r: Room, now: number) {
  r.deadline = r.game?.active && r.timer.mode !== 'off' ? now + r.timer.seconds * 1000 : null
}
function updateGame(
  r: Room,
  g: Game,
  now: number,
  entry?: string | Omit<HistoryEntry, 'at'>,
  auto = false,
) {
  const previous = r.game
  if (!previous) r.gameStartedAt = now
  if (!g.active) r.gameEndedAt = now
  if (previous?.active && (!g.active || previous.turn !== g.turn)) {
    const id = previous.active
    const elapsed = Math.max(0, now - previous.startedAt)
    r.turnTotalsMs = { ...r.turnTotalsMs, [id]: (r.turnTotalsMs?.[id] ?? 0) + elapsed }
  }
  if (previous?.active && g.pile.length === previous.pile.length - 1) {
    const id = previous.active
    const draw = { turn: previous.turn, auto, hand: previous.hands[id], board: previous.turnStart }
    // Game transitions never mutate prior hands or boards. Copy on append
    // so a failed commit cannot change the previous room's draw history.
    r.draws = { ...r.draws, [id]: [...(r.draws?.[id] ?? []), draw] }
    const drawnCard = previous.pile[0]
    if (drawnCard !== undefined) {
      r.drawnCards = {
        ...r.drawnCards,
        [id]: { ...r.drawnCards?.[id], [previous.turn]: drawnCard },
      }
    }
  }
  if (entry && typeof entry !== 'string' && previous?.active) {
    const playerId = previous.active
    const place =
      entry.kind === 'play' && !g.hands[playerId]?.length
        ? g.placements.find((p) => p.id === playerId)?.rank
        : undefined
    log(r, now, { ...entry, playerId, turn: previous.turn, ...(place && { place }) })
  } else if (entry) log(r, now, entry)
  for (const place of g.placements.slice(previous?.placements.length ?? 0)) {
    const player = r.players.find((p) => p.id === place.id)
    if (player)
      log(r, now, {
        text: player.name + ' placed #' + place.rank,
        playerId: player.id,
        place: place.rank,
      })
  }
  if (!g.active || previous?.turn !== g.turn) delete r.replayDraft
  r.game = g
  if (!g.active || previous?.turn !== g.turn) setTimer(r, now)
  if (!g.active) log(r, now, 'Game over')
}

function drawEntry(r: Room, g: Game, next: Game, description: string) {
  const text = g.pile.length ? description : 'The draw pile is empty'
  // A discarded draft must never become a public turn replay.
  if (!validBoard(g.board)) return { text: text + ' — starting board restored' }
  const replayTurn = recordTurn(r, g, next, 'draw')
  return replayTurn ? { text, replayTurn } : { text }
}

function forceDraw(r: Room, g: Game, now: number, skipped: boolean) {
  const name = r.players.find((s) => s.id === g.active)!.name
  const text = name + (skipped ? ' was skipped and drew a card' : ' drew automatically')
  const next = autoDraw(g, now)
  updateGame(
    r,
    next,
    now,
    { ...drawEntry(r, g, next, text), kind: skipped ? 'skip' : 'auto' },
    true,
  )
}
function checkDeal(r: Room, size: number) {
  requireRule(
    validHandSize(size, r.players.length),
    `Choose ${MIN_HAND_SIZE}–${maxHandSize(r.players.length)} cards per player to leave a draw pile.`,
  )
}
export function execute(r: Room, actor: string, c: Command, now: number) {
  const p = r.players.find((p) => p.id === actor)
  requireRule(p && p.offline === null, 'Seat unavailable.')
  const key = actor + '/' + c.id
  requireRule(!r.recent.includes(key), 'Command already received.')
  requireRule(c.version === r.version, 'The table changed. Please try again.')
  const a = c.action,
    g = r.game
  const host = () => requireRule(r.host === actor, 'Only the host can do that.')
  switch (a.type) {
    case 'appearance':
      requireRule(!g, 'Appearance can only change in the lobby.')
      requireRule(
        !r.players.some((s) => s !== p && s.avatar === a.avatar),
        'That critter is taken.',
      )
      requireRule(!r.players.some((s) => s !== p && s.color === a.color), 'That color is taken.')
      p.avatar = a.avatar ?? p.avatar
      p.color = a.color ?? p.color
      break
    case 'leave':
      if (g) {
        p.offline = now
        // Keep the final standings stable as viewers leave the results screen.
        if (!g.active) p.digest = ''
      } else r.players = r.players.filter((s) => s !== p)
      log(r, now, p.name + ' left')
      if (r.host === actor) transfer(r, now)
      break
    case 'handSize':
      host()
      requireRule(!g, 'Hand size can only change in the lobby.')
      checkDeal(r, a.handSize)
      r.handSize = a.handSize
      break
    case 'rematch':
      host()
      requireRule(g?.active === null, 'Finish the game before returning to the lobby.')
      // Explicit leavers remain on the podium but no longer own a seat.
      // Keep disconnected seats so their existing resume tokens still work.
      r.players = r.players.filter((seat) => seat.digest !== '')
      r.game = null
      delete r.extensionsLeft
      delete r.gameStartedAt
      delete r.gameEndedAt
      delete r.turnTotalsMs
      r.deadline = null
      r.history = []
      delete r.replayDraft
      delete r.replays
      r.draws = {}
      delete r.drawnCards
      r.reviewFrom = 1
      log(r, now, 'Returned to the lobby')
      break
    case 'start':
      host()
      requireRule(!g && r.players.length >= 2, 'Need at least two players in the lobby.')
      checkDeal(r, r.handSize)
      updateGame(
        r,
        startGame(
          r.players.map((s) => s.id),
          seed(),
          now,
          r.handSize,
        ),
        now,
        'Game started',
      )
      break
    case 'lock':
      host()
      requireRule(!g, 'Already started.')
      r.locked = a.locked
      break
    case 'timer':
      host()
      requireRule(!g || g.active, 'Game over.')
      r.timer = a.timer
      setTimer(r, now)
      log(r, now, 'Timer updated')
      break
    case 'kick':
    case 'transfer':
    case 'remove': {
      host()
      const target = r.players.find((s) => s.id === a.id)
      requireRule(target && target !== p, 'Choose another player.')
      if (a.type === 'transfer') {
        requireRule(target.offline === null, 'Player is offline.')
        transfer(r, now, target.id)
        break
      }
      if (a.type === 'kick') requireRule(!g, 'Already started.')
      else {
        requireRule(
          g?.active && target.offline !== null && g.hands[target.id]?.length,
          'Only disconnected, unfinished players can be removed.',
        )
        updateGame(r, removePlayer(g, target.id, seed(), now), now)
      }
      r.players = r.players.filter((s) => s !== target)
      log(r, now, target.name + ' was removed')
      break
    }
    case 'extend': {
      requireRule(g?.active === actor, 'It is not your turn.')
      requireRule(r.timer.mode !== 'off' && r.deadline !== null, 'The turn timer is off.')
      requireRule(r.timer.mode !== 'auto' || now < r.deadline, 'The turn timer has expired.')
      const left = r.extensionsLeft?.[actor] ?? TIME_EXTENSIONS
      requireRule(left > 0, 'No time extensions left.')
      r.extensionsLeft = { ...r.extensionsLeft, [actor]: left - 1 }
      setTimer(r, now)
      break
    }
    case 'skip': {
      host()
      requireRule(g?.active, 'There is no active turn to skip.')
      requireRule(r.timer.mode === 'grace', 'Skipping is only available in grace mode.')
      requireRule(r.deadline !== null && r.deadline <= now, 'The turn timer has not expired yet.')
      forceDraw(r, g, now, true)
      break
    }
    case 'end':
      host()
      requireRule(g?.active && g.placements.length, 'A player must finish first.')
      updateGame(r, endGame(g), now, 'Host ended the game')
      break
    default: {
      requireRule(g?.active === actor, 'It is not your turn.')
      let next: Game
      try {
        next = apply(g, actor, a, now)
      } catch {
        throw new Refused(
          a.type === 'meld'
            ? 'Play three cards forming one valid set on a valid table.'
            : 'That move is invalid. Check the table and try again.',
        )
      }
      if (a.type === 'draw') {
        updateGame(r, next, now, {
          ...drawEntry(r, g, next, p.name + ' drew a card'),
          kind: 'draw',
        })
        break
      }
      const entry =
        a.type === 'play'
          ? playedEntry(p.name, [a.card], next.board)
          : a.type === 'meld'
            ? playedEntry(p.name, a.cards, next.board)
            : undefined
      const replayTurn = recordTurn(r, g, next, a.type)
      updateGame(
        r,
        next,
        now,
        entry && { ...entry, kind: 'play', ...(replayTurn && { replayTurn }) },
      )
    }
  }
  r.recent.push(key)
  if (r.recent.length > 128) r.recent.shift()
}
function skipAt(r: Room) {
  const seat = r.players.find((p) => p.id === r.game?.active)
  return seat?.offline != null ? Math.max(r.game!.startedAt, seat.offline) + disconnectGrace : null
}
export function due(r: Room, now: number) {
  const host = r.players.find((s) => s.id === r.host)
  const hostDue =
    host?.offline != null &&
    host.offline + disconnectGrace <= now &&
    r.players.some((s) => s.offline === null)
  const skipTime = skipAt(r)
  const skipDue = skipTime !== null && skipTime <= now && r.players.some((s) => s.offline === null)
  const drawDue =
    skipTime === null && r.timer.mode === 'auto' && r.deadline !== null && r.deadline <= now
  return { hostDue, skipDue, drawDue }
}
export function tick(r: Room, now: number) {
  const d = due(r, now)
  if (d.hostDue) transfer(r, now)
  const g = r.game
  if (g?.active && (d.skipDue || d.drawDue)) {
    forceDraw(r, g, now, d.skipDue)
  }
  return d.hostDue || d.skipDue || d.drawDue
}
export function view(r: Room, me: string, now: number): RoomView {
  const g = r.game
  const placed = g ? new Set(g.placements.map((p) => p.id)) : null
  let spectatorHands: Record<string, number[]> | undefined
  if (
    g &&
    g.active !== null &&
    g.active !== me &&
    placed?.has(me) &&
    r.players.some((p) => p.id === me) &&
    g.hands[me]?.length === 0
  ) {
    const hands: Record<string, number[]> = {}
    for (const p of r.players) {
      if (placed.has(p.id)) continue
      const cards = g.hands[p.id]
      if (cards && cards.length > 0) hands[p.id] = cards.slice()
    }
    if (Object.keys(hands).length > 0) spectatorHands = hands
  }
  const isSeated = r.players.some((p) => p.id === me)
  const myDraws = isSeated ? r.drawnCards?.[me] : undefined
  const history = r.history.map((entry) => {
    // A play (including a new trio) contributes exactly one final journal
    // edit from the hand. Only earlier edits rearranged existing cards.
    // Draws contribute no edit of their own. Apply this to saved games too.
    if (entry.replayTurn !== undefined) {
      const replay = r.replays?.[entry.replayTurn]
      if (!replay || replay.changes.length <= (entry.cards?.length ? 1 : 0)) {
        entry = { ...entry }
        delete entry.replayTurn
      }
    }
    if (
      myDraws &&
      entry.playerId === me &&
      entry.turn !== undefined &&
      (entry.kind === 'draw' || entry.kind === 'auto' || entry.kind === 'skip')
    ) {
      const drawnCard = myDraws[entry.turn]
      if (drawnCard !== undefined) return { ...entry, drawnCard }
    }
    return entry
  })
  return {
    code: r.code,
    version: r.version,
    me,
    now,
    gameStartedAt: r.gameStartedAt,
    gameEndedAt: r.gameEndedAt,
    host: r.host,
    locked: r.locked,
    handSize: r.handSize,
    timer: r.timer,
    history,
    players: r.players.map(({ id, name, color, avatar, offline }) => ({
      id,
      name,
      color,
      avatar,
      connected: offline === null,
      count: g?.hands[id]?.length ?? 0,
      rank: g?.placements.find((p) => p.id === id)?.rank ?? null,
      timeUsedMs: r.turnTotalsMs?.[id] ?? 0,
    })),
    game: g && {
      board: g.board,
      hand: g.hands[me] ?? [],
      ...(spectatorHands ? { spectatorHands } : {}),
      active: g.active,
      turn: g.turn,
      turnStartedAt: g.startedAt,
      canUndo: g.undo.length > 0,
      dirty: g.undo.length > 0,
      valid: validBoard(g.board),
      pileCount: g.pile.length,
      extensionsLeft: r.extensionsLeft?.[me] ?? TIME_EXTENSIONS,
      deadline: r.deadline,
      skipAt: skipAt(r),
    },
  }
}
