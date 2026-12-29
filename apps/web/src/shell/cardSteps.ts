import {
  rank,
  type BoardChange,
  type Group,
  type MissOption,
  type TurnReplay,
} from '@thodjod/shared'
import { CARD_STEP, CARD_WIDTH, MAX_BOARD_X, groupHeight } from '../table/model'

export type ReplayStep = {
  cards: number[]
  played: boolean
  target: Group
  board: Group[]
}

// A suggestion has no recorded drag order. Prefer the original copy of a
// duplicated face in an unchanged run prefix, and play the other copy last.
export function reviewReplay(start: Group[], option: MissOption): TurnReplay {
  const kept = start.length - option.changed.length
  const replacements = option.replacements.map((g) => ({ ...g, cards: g.cards.slice() }))
  // The solver may allocate the old column to a single borrowed tail
  // before it lays out the rest of the run. Keep that prefix in place.
  for (const index of option.changed) {
    const source = start[index]
    const prefix = replacements.find(
      (g) => g.cards[0] === source.cards[0] && g.cards[1] === source.cards[1],
    )
    const occupant = replacements.find((g) => g.x === source.x && g.y === source.y)
    if (!prefix || prefix === occupant || prefix.cards.length > source.cards.length) continue
    if (occupant) Object.assign(occupant, { x: prefix.x, y: prefix.y })
    Object.assign(prefix, { x: source.x, y: source.y })
  }
  for (const g of replacements) {
    const source = start.find((s) => s.x === g.x && s.y === g.y)
    if (source) {
      for (const [i, id] of g.cards.entries()) {
        const original = source.cards[i]
        if (original === id) continue
        if (!option.cards.includes(id) || original % 52 !== id % 52) break
        const other = replacements.find((r) => r.cards.includes(original))
        if (!other) break
        other.cards[other.cards.indexOf(original)] = id
        g.cards[i] = original
      }
    }
    // Same-rank sets have no required suit order. Don't open a gap for
    // a hand card when it can just be added to the exposed end.
    if (g.cards.every((id) => rank(id) === rank(g.cards[0]))) {
      const order = (id: number) => {
        const index = source?.cards.indexOf(id) ?? -1
        if (index >= 0) return index
        return (source?.cards.length ?? 0) + Number(option.cards.includes(id))
      }
      g.cards.sort((a, b) => order(a) - order(b))
    }
  }
  return {
    start,
    changes: [{ removed: option.changed, added: replacements.map((g, i) => [kept + i, g]) }],
  }
}

export function overlaps(a: Group, b: Group, gap = 0) {
  return (
    Math.abs(a.x - b.x) < CARD_WIDTH + gap &&
    a.y + groupHeight(a.cards.length) + gap > b.y &&
    b.y + groupHeight(b.cards.length) + gap > a.y
  )
}

// A recorded table can itself contain overlapping stacks. Keep the public
// groups and their indices intact, moving only a conflicting display position.
function openSpot(g: Group, occupied: Group[]): Group {
  if (!occupied.some((other) => overlaps(g, other))) return g
  const xs = new Set([g.x, 0, MAX_BOARD_X])
  const ys = new Set([g.y, 0])
  for (const other of occupied) {
    xs.add(other.x + CARD_WIDTH + 20)
    xs.add(other.x - CARD_WIDTH - 20)
    ys.add(other.y + groupHeight(other.cards.length) + 16)
    ys.add(other.y - groupHeight(g.cards.length) - 16)
  }
  let best = g
  let distance = Infinity
  for (const x of xs)
    for (const y of ys) {
      if (x < 0 || x > MAX_BOARD_X || y < 0) continue
      const d = (g.x - x) ** 2 + (g.y - y) ** 2
      if (d >= distance) continue
      const candidate = { ...g, x, y }
      if (!occupied.some((other) => overlaps(candidate, other, 10))) {
        best = candidate
        distance = d
      }
    }
  return best
}

function planChange(board: Group[], change: BoardChange, steps: ReplayStep[]) {
  const kept = board.filter((_, i) => !change.removed.includes(i))
  const sources = change.removed.map((i) => board[i])
  const reserved = kept.slice()
  const targets = change.added.map(([, group]) => {
    const target = openSpot(group, reserved)
    reserved.push(target)
    return target
  })
  const end = kept.slice()
  change.added.forEach(([index], i) => end.splice(index, 0, targets[i]))
  const targetOf = new Map<number, Group>()
  for (const target of targets) for (const id of target.cards) targetOf.set(id, target)
  const existing = new Set(sources.flatMap((g) => g.cards))
  const fixed = new Set<number>()
  for (const source of sources) {
    const target = targets.find((g) => g.x === source.x && g.y === source.y)
    if (!target) continue
    let last = -1
    for (const id of source.cards) {
      const i = target.cards.indexOf(id)
      if (i > last) {
        fixed.add(id)
        last = i
      }
    }
  }

  const first = steps.length
  let working = board
  const staged = new Set<Group>()
  // Build only at the actual destination. Existing cards there must all
  // belong to this set before more cards can join them.
  function place(cards: number[], target: Group, played: boolean, source?: Group, stage = false) {
    const rest = source?.cards.filter((id) => !cards.includes(id)) ?? []
    const next = working.filter((g) => g !== source)
    if (source && rest.length) next.push({ ...source, cards: rest })
    let landing: Group
    if (stage) {
      landing = openSpot({ ...target, cards }, [...reserved, ...working])
      staged.add(landing)
    } else {
      const anchor = next.find((g) =>
        g.cards.some((id) => fixed.has(id) && targetOf.get(id) === target),
      )
      if (anchor) {
        if (!anchor.cards.every((id) => fixed.has(id))) return false
        next.splice(next.indexOf(anchor), 1)
      }
      if (next.some((g) => overlaps(target, g))) return false
      const joined = target.cards.filter((id) => cards.includes(id) || anchor?.cards.includes(id))
      // Reserve the head of a new run for a pending prepend, so its tail
      // lands at its final height and never needs a second shuffle.
      const offset =
        anchor && anchor.y === target.y ? 0 : target.cards.indexOf(joined[0]) * CARD_STEP
      landing = { x: target.x, y: target.y + offset, cards: joined }
      cards.forEach((id) => fixed.add(id))
    }
    next.push(landing)
    working = next
    steps.push({ cards, played, target, board: working })
    return true
  }

  while (fixed.size < existing.size) {
    // Take the exposed end first and keep the longest connected block
    // whose order and adjacency survive the move.
    const choices = []
    for (const source of working) {
      const ids = source.cards
      const last = ids.findLastIndex((id) => existing.has(id) && !fixed.has(id))
      if (last < 0) continue
      const target = targetOf.get(ids[last])!
      let i = last,
        j = target.cards.indexOf(ids[last])
      while (i > 0 && j > 0 && !fixed.has(ids[i - 1]) && ids[i - 1] === target.cards[j - 1]) {
        i--
        j--
      }
      choices.push({
        source,
        target,
        cards: ids.slice(i, last + 1),
        covered: ids.length - last - 1,
        slot: j,
      })
    }
    choices.sort((a, b) => a.covered - b.covered || a.slot - b.slot)
    if (choices.some((c) => place(c.cards, c.target, false, c.source))) continue
    // A swap can have a circular dependency. Park just one block on empty
    // felt outside every destination, then drain the newly opened lane.
    const blocked = choices.find((c) => !staged.has(c.source))!
    place(blocked.cards, blocked.target, false, blocked.source, true)
  }
  for (const target of targets) {
    const incoming = target.cards.filter((id) => !existing.has(id))
    if (incoming.length) place(incoming, target, true)
  }
  // Action indices in the next History edit refer to this exact ordering.
  if (steps.length > first) steps.at(-1)!.board = end
  return end
}

export function planSteps(replay: TurnReplay) {
  const start: Group[] = []
  for (const g of replay.start) start.push(openSpot(g, start))
  const steps: ReplayStep[] = []
  let board = start
  for (const change of replay.changes) board = planChange(board, change, steps)
  return { start, steps }
}
