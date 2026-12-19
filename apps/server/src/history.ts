import { rank, suit, type Group } from '@thodjod/shared'

const TOTAL_CARDS = 156
const SUIT_SYMBOLS = ['♠', '♥', '♣', '♦'] as const

function isValidCardId(id: number): boolean {
  return Number.isInteger(id) && id >= 0 && id < TOTAL_CARDS
}

function rankLabel(r: number): string {
  if (r === 1) return 'A'
  if (r === 11) return 'J'
  if (r === 12) return 'Q'
  if (r === 13) return 'K'
  return String(r)
}

export function cardLabel(id: number): string {
  const s = SUIT_SYMBOLS[suit(id)] ?? '?'
  return `${rankLabel(rank(id))}${s}`
}

export function playedEntry(
  name: string,
  cards: number[],
  board: Group[],
): { text: string; cards: number[]; groups: number[][] } {
  // Use only public board cards, in meld order. Copy membership for later lookup.
  const requested = new Set(cards)
  const groups = board
    .map((group) => group.cards.filter(isValidCardId))
    .filter((ids) => ids.some((id) => requested.has(id)))
  const publicCards = [...new Set(groups.flat().filter((id) => requested.has(id)))]

  const text =
    publicCards.length > 0
      ? `${name} played ${publicCards.map(cardLabel).join(', ')}`
      : `${name} played`

  return { text, cards: publicCards, groups }
}
