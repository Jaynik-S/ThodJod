import loadHighs from 'highs'
import type { DrawSnapshot, Group, MissOption, MissTurn } from '@thodjod/shared'
import { isMeld, validBoard } from './meld.js'
import { findOpenSpace, groupHeight } from './placement.js'
import { GROUP_WIDTH } from './types.js'

const face = (id: number) => id % 52
const faces = Array.from({ length: 52 }, (_, i) => i)
const patterns: number[][] = []
for (let r = 0; r < 13; r++) {
  const set = [r, r + 13, r + 26, r + 39]
  patterns.push(set, ...set.map((c) => set.filter((x) => x !== c)))
}
// Any longer run splits into a triple and a run of at least three.
// The last slot can be high Ace. There is no slot after it.
for (let s = 0; s < 4; s++) {
  for (let n = 3; n <= 5; n++) {
    for (let start = 0; start + n <= 14; start++) {
      patterns.push(Array.from({ length: n }, (_, i) => s * 13 + ((start + i) % 13)))
    }
  }
}
const trios = patterns.filter((p) => p.length === 3)

const containing = faces.map((f) => patterns.filter((p) => p.includes(f)))

// Tiny covers are much cheaper to prove directly than starting a MIP.
// Test every one-stack case before pairs. Larger cases use the full model.
function smallCover(board: Group[], card: number) {
  const counts = new Uint8Array(52)
  function partition(f: number): number[][] | null {
    if (f === -1) return []
    for (const p of containing[f]) {
      if (!p.every((x) => counts[x])) continue
      for (const x of p) counts[x]--
      const rest = partition(counts.findIndex((n) => n > 0))
      for (const x of p) counts[x]++
      if (rest) return [p, ...rest]
    }
    return null
  }
  function tryGroups(changed: number[]) {
    counts.fill(0)
    counts[face(card)]++
    for (const i of changed) for (const id of board[i].cards) counts[face(id)]++
    const melds = partition(face(card))
    return melds ? { changed, melds } : null
  }
  for (let i = 0; i < board.length; i++) {
    const result = tryGroups([i])
    if (result) return result
  }
  for (let i = 0; i < board.length; i++)
    for (let j = 0; j < i; j++) {
      if (board[i].cards.length + board[j].cards.length > 12) continue
      const result = tryGroups([i, j])
      if (result) return result
    }
  return null
}

const solver = await loadHighs()

// Each row requires exactly the available count of one face. One binary
// variable per original stack reserves its physical copies, even for long
// runs. Every other pattern may be used repeatedly, up to the row counts.
// Maximizing reservations is equivalent to minimizing changed stacks.
function cover(board: Group[], card: number) {
  const counts = new Uint8Array(52)
  for (const group of board) for (const id of group.cards) counts[face(id)]++
  counts[face(card)]++
  const usable = patterns.filter((p) => p.every((f) => counts[f]))
  if (!usable.some((p) => p.includes(face(card)))) return null
  const keep = board.map((_, i) => 'k' + i)
  const fresh = usable.map((_, i) => 'm' + i)
  const rows = faces.map(() => [] as string[])
  board.forEach((g, i) => g.cards.forEach((c) => rows[face(c)].push(keep[i])))
  usable.forEach((p, i) => p.forEach((f) => rows[f].push(fresh[i])))
  const model = [
    'Maximize',
    keep.join(' + '),
    'Subject To',
    ...rows.flatMap((row, f) => (row.length ? [row.join(' + ') + ' = ' + counts[f]] : [])),
    'Binary',
    keep.join(' '),
    'Generals',
    fresh.join(' '),
    'End',
  ].join('\n')
  const result = solver.solve(model, { output_flag: false, mip_rel_gap: 0, mip_abs_gap: 0 })
  if (result.Status === 'Infeasible') return null
  if (result.Status !== 'Optimal') throw new Error('Review solve failed: ' + result.Status)
  const value = (key: string) => Math.round(result.Columns[key].Primal)
  const changed = keep.flatMap((k, i) => (value(k) ? [] : [i]))
  const melds = usable.flatMap((p, i) => Array<number[]>(value(fresh[i])).fill(p))
  return { changed, melds }
}

function layout(board: Group[], changed: number[], stacks: number[][]) {
  const result = board.filter((_, i) => !changed.includes(i))
  const places = changed.map((i) => board[i])
  for (const cards of stacks) {
    const fits = (p: Group) =>
      result.every(
        (g) =>
          Math.abs(p.x - g.x) >= GROUP_WIDTH + 4 ||
          p.y + groupHeight(cards.length) + 4 <= g.y ||
          g.y + groupHeight(g.cards.length) + 4 <= p.y,
      )
    const overlap = (p: Group) => p.cards.filter((c) => cards.includes(c)).length
    const pos =
      places.filter(fits).sort((a, b) => overlap(b) - overlap(a))[0] ??
      findOpenSpace(result, cards.length)
    result.push({ x: pos.x, y: pos.y, cards })
  }
  if (!validBoard(result)) throw new Error('Invalid review layout')
  return result.slice(board.length - changed.length)
}

function single(board: Group[], card: number) {
  for (const [i, g] of board.entries()) {
    for (const cards of [
      [...g.cards, card],
      [card, ...g.cards],
    ]) {
      if (isMeld(cards)) return { changed: [i], replacements: layout(board, [i], [cards]) }
    }
  }
  const solution = smallCover(board, card) ?? cover(board, card)
  if (!solution) return null
  const { changed, melds } = solution
  const pool = faces.map(() => [] as number[])
  for (const i of changed) for (const c of board[i].cards) pool[face(c)].push(c)
  pool[face(card)].push(card)
  const stacks = melds.map((p) => p.map((f) => pool[f].pop()!))
  if (pool.some((ids) => ids.length)) throw new Error('Incomplete review cover')
  // Rejoin adjacent run fragments for a shorter, more readable replay.
  for (let i = 0; i < stacks.length; i++) {
    const j = stacks.findIndex((s, j) => i !== j && isMeld([...stacks[i], ...s]))
    if (j < 0) continue
    stacks[i].push(...stacks[j])
    stacks.splice(j, 1)
    i = -1
  }
  return { changed, replacements: layout(board, changed, stacks) }
}

export function analyzeDraw(draw: DrawSnapshot): MissTurn | null {
  const { board, hand } = draw
  const copies = faces.map((f) => hand.filter((c) => face(c) === f))
  const options: MissOption[] = []
  for (const p of trios) {
    if (!p.every((f) => copies[f].length)) continue
    const cards = p.map((f) => copies[f][0])
    options.push({
      cards,
      highlight: p.flatMap((f) => copies[f]),
      changed: [],
      replacements: layout(board, [], [cards]),
    })
  }
  for (const highlight of copies) {
    if (!highlight.length) continue
    const result = single(board, highlight[0])
    if (result) options.push({ cards: [highlight[0]], highlight, ...result })
  }
  options.sort(
    (a, b) => a.changed.length - b.changed.length || a.replacements.length - b.replacements.length,
  )
  return options.length ? { ...draw, options } : null
}
