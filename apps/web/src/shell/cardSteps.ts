import type { BoardChange, Group, MissOption, TurnReplay } from '@thodjod/shared'

export type CardStep = {
  card: number
  played: boolean
  target: Group
  anchor?: number
  before?: boolean
  end?: Group[]
}

export function reviewReplay(start: Group[], option: MissOption): TurnReplay {
  const kept = start.length - option.changed.length
  return {
    start,
    changes: [
      {
        removed: option.changed,
        added: option.replacements.map((group, i) => [kept + i, group]),
      },
    ],
  }
}

// Preserve cards that stay together in order at the same spot. In particular,
// inserting a card doesn't make all the cards below it separate moves. Reading
// in source order also keeps the original prefix when a suffix moves upward.
function planChange(board: Group[], { removed, added }: BoardChange, steps: CardStep[]) {
  const end = board.filter((_, i) => !removed.includes(i))
  const targets = added.map(([, group]) => group)
  for (const [i, group] of added) end.splice(i, 0, group)
  const onBoard = new Set<number>()
  const settled = new Set<number>()
  const matched = new Set<Group>()
  for (const i of removed) {
    const source = board[i]
    const target = targets.find(
      (g) =>
        !matched.has(g) &&
        g.x === source.x &&
        g.y === source.y &&
        source.cards.some((id) => g.cards.includes(id)),
    )
    if (target) matched.add(target)
    let last = -1
    for (const id of source.cards) {
      onBoard.add(id)
      const index = target?.cards.indexOf(id) ?? -1
      if (index > last) {
        settled.add(id)
        last = index
      }
    }
  }

  // First regroup the existing board, then place incoming cards. Anchor to a
  // physical neighbour so identical faces and overlapping stacks stay distinct.
  const initial = steps.length
  for (const played of [false, true]) {
    for (const target of targets) {
      const { cards } = target
      for (const [i, card] of cards.entries()) {
        const incoming = !onBoard.has(card)
        if (settled.has(card) || incoming !== played) continue
        const left = cards.slice(0, i).findLast((id) => settled.has(id))
        const right = cards.slice(i + 1).find((id) => settled.has(id))
        steps.push({ card, played, target, anchor: left ?? right, before: left === undefined })
        settled.add(card)
      }
    }
  }
  // Preserve the engine's exact stack order at every action boundary.
  if (steps.length > initial) steps[steps.length - 1].end = end
  return end
}

export function planSteps(replay: TurnReplay) {
  let board = replay.start
  const steps: CardStep[] = []
  for (const change of replay.changes) board = planChange(board, change, steps)
  return steps
}

export function moveCard(board: Group[], step: CardStep): Group[] {
  if (step.end) return step.end
  const { card, target, anchor, before } = step
  const next = board.slice()
  const source = next.findIndex((g) => g.cards.includes(card))
  if (source >= 0) {
    const group = next[source]
    const cards = group.cards.filter((id) => id !== card)
    if (cards.length) next[source] = { ...group, cards }
    else next.splice(source, 1)
  }
  if (anchor === undefined) next.push({ x: target.x, y: target.y, cards: [card] })
  else {
    const i = next.findIndex((g) => g.cards.includes(anchor))
    const group = next[i]
    const cards = group.cards.slice()
    cards.splice(cards.indexOf(anchor) + (before ? 0 : 1), 0, card)
    next[i] = { ...group, cards }
  }
  return next
}
