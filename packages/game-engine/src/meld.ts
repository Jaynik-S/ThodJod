import { rank, suit, type Group } from '@thodjod/shared'
import { isValidCardId } from './types.js'

export function isMeld(cards: readonly number[]): boolean {
  const len = cards.length
  if (len < 3) return false

  const seenIds = new Set<number>()
  for (let i = 0; i < len; i++) {
    const card = cards[i]!
    if (!isValidCardId(card) || seenIds.has(card)) return false
    seenIds.add(card)
  }

  // Check set: 3 or 4 cards of equal rank with distinct suits.
  if (len <= 4) {
    const targetRank = rank(cards[0]!)
    let sameRank = true
    const seenSuits = new Set<number>()
    for (let i = 0; i < len; i++) {
      const card = cards[i]!
      if (rank(card) !== targetRank) {
        sameRank = false
        break
      }
      seenSuits.add(suit(card))
    }
    if (sameRank) {
      return seenSuits.size === len
    }
  }

  // Check run: ascending consecutive cards of the same suit, A low or A high, never K-A-2.
  if (len > 13) return false
  const targetSuit = suit(cards[0]!)
  for (let i = 1; i < len; i++) {
    if (suit(cards[i]!) !== targetSuit) return false
  }

  // Case 1: Ace low (or no Ace at end): strictly consecutive ranks 1..13.
  let ascendingLow = true
  for (let i = 1; i < len; i++) {
    if (rank(cards[i]!) !== rank(cards[i - 1]!) + 1) {
      ascendingLow = false
      break
    }
  }
  if (ascendingLow) return true

  // Case 2: Ace high: last card is Ace (effective rank 14), preceding cards consecutive up to K (13).
  // Since len <= 13 and effRank ends at 14, effRank[0] >= 2 so Ace cannot appear twice.
  if (rank(cards[len - 1]!) !== 1) return false
  for (let i = 1; i < len; i++) {
    const prev = rank(cards[i - 1]!)
    const curr = i === len - 1 ? 14 : rank(cards[i]!)
    if (curr !== prev + 1) return false
  }
  return true
}

export function sortMeld(cards: readonly number[]): number[] {
  if (cards.length === 0) return []
  const firstRank = rank(cards[0]!)
  if (cards.every((c) => rank(c) === firstRank)) {
    return cards.slice().sort((a, b) => suit(a) - suit(b) || a - b)
  }

  const firstSuit = suit(cards[0]!)
  if (cards.every((c) => suit(c) === firstSuit)) {
    const byRank = cards.slice().sort((a, b) => rank(a) - rank(b) || a - b)
    const hasAce = byRank.some((c) => rank(c) === 1)
    const hasKing = byRank.some((c) => rank(c) === 13)
    const hasTwo = byRank.some((c) => rank(c) === 2)
    if (hasAce && hasKing && !hasTwo) {
      return byRank.slice().sort((a, b) => {
        const ra = rank(a) === 1 ? 14 : rank(a)
        const rb = rank(b) === 1 ? 14 : rank(b)
        return ra - rb || a - b
      })
    }
    return byRank
  }

  return cards.slice()
}

export function validBoard(board: readonly Group[]): boolean {
  const seen = new Set<number>()
  for (let i = 0; i < board.length; i++) {
    const group = board[i]!
    if (!isMeld(group.cards)) return false
    for (let j = 0; j < group.cards.length; j++) {
      const card = group.cards[j]!
      if (seen.has(card)) return false
      seen.add(card)
    }
  }
  return true
}
