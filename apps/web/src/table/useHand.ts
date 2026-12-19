import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { reorderHand, sortHandByRank, sortHandBySuit, syncHandOrder } from './model'

export const DRAWN_HIGHLIGHT_MS = 3000

export type SortMode = 'manual' | 'rank' | 'suit'

export interface HandState {
  readonly sortMode: SortMode
  readonly manualOrder: readonly number[]
}

export interface DrawnHighlight {
  readonly id: number
  readonly seq: number
}

export interface UseHandResult {
  orderedHand: number[]
  sortMode: SortMode
  sortRank: () => void
  sortSuit: () => void
  reorder: (from: number, to: number) => void
  drawnId: number | null
}

function arraysEqual(a: readonly number[], b: readonly number[]) {
  return a.length === b.length && a.every((id, index) => b[index] === id)
}

export function createInitialHandState(serverHand: readonly number[]): HandState {
  return {
    sortMode: 'manual',
    manualOrder: syncHandOrder([], serverHand),
  }
}

/**
 * Computes the displayed hand order from local manual order, authoritative server card IDs,
 * and the active sort mode, always matching cards by exact physical card ID.
 */
export function computeOrderedHand(
  manualOrder: readonly number[],
  serverHand: readonly number[],
  sortMode: SortMode,
): number[] {
  const synced = syncHandOrder(manualOrder, serverHand)
  if (sortMode === 'rank') return sortHandByRank(synced)
  if (sortMode === 'suit') return sortHandBySuit(synced)
  return synced
}

/**
 * Reconciles stored hand state with a new server hand snapshot while keeping the active sort mode.
 * Returns the previous state object unchanged when no effective order change occurred.
 */
export function syncHandState(state: HandState, serverHand: readonly number[]): HandState {
  const nextOrder = computeOrderedHand(state.manualOrder, serverHand, state.sortMode)
  if (arraysEqual(state.manualOrder, nextOrder)) {
    return state
  }
  return {
    sortMode: state.sortMode,
    manualOrder: nextOrder,
  }
}

/**
 * Activates Rank or Suit sorting and updates stored order from the current server hand.
 */
export function applySortMode(
  state: HandState,
  serverHand: readonly number[],
  mode: Exclude<SortMode, 'manual'>,
): HandState {
  const nextOrder = computeOrderedHand(state.manualOrder, serverHand, mode)
  if (state.sortMode === mode && arraysEqual(state.manualOrder, nextOrder)) {
    return state
  }
  return {
    sortMode: mode,
    manualOrder: nextOrder,
  }
}

/**
 * Applies a manual drag reorder on the currently displayed hand order and switches
 * sortMode to 'manual' when a card actually changes index.
 */
export function applyManualReorder(
  state: HandState,
  serverHand: readonly number[],
  fromIndex: number,
  toIndex: number,
): HandState {
  const current = computeOrderedHand(state.manualOrder, serverHand, state.sortMode)
  if (fromIndex < 0 || fromIndex >= current.length) return state
  const clampedTarget = Math.max(0, Math.min(current.length - 1, toIndex))
  if (fromIndex === clampedTarget) return state
  return {
    sortMode: 'manual',
    manualOrder: reorderHand(current, fromIndex, clampedTarget),
  }
}

/**
 * Detects a single newly drawn physical card between consecutive server hand snapshots.
 * Returns the physical card ID only when:
 * - the previous hand was non-empty (prevents initial deal / post-finish new game highlights),
 * - no previously held cards were removed (prevents hand-replacement / new-game highlights), and
 * - exactly one new physical card ID appeared (manual draw or server auto-draw).
 */
export function detectDrawnCard(
  prevHand: readonly number[] | null,
  nextHand: readonly number[],
): number | null {
  if (!prevHand?.length || nextHand.length !== prevHand.length + 1) return null
  const next = new Set(nextHand)
  if (!prevHand.every((id) => next.delete(id))) return null
  return next.values().next().value ?? null
}

/**
 * Computes the next drawn-card highlight state from a server hand transition.
 * Preserves the existing highlight reference across repeated snapshots or unrelated removals,
 * clears it immediately if the highlighted card leaves the hand or a new deal arrives,
 * and replaces it with a new sequence token when a single new card is drawn.
 */
export function nextDrawnHighlight(
  current: DrawnHighlight | null,
  prevHand: readonly number[] | null,
  nextHand: readonly number[],
): DrawnHighlight | null {
  const newlyDrawn = detectDrawnCard(prevHand, nextHand)
  if (newlyDrawn !== null) {
    return {
      id: newlyDrawn,
      seq: (current?.seq ?? 0) + 1,
    }
  }

  if (current === null) {
    return null
  }

  if (!nextHand.includes(current.id) || nextHand.some((id) => !prevHand?.includes(id))) {
    return null
  }

  return current
}

export function useHand(serverHand: number[]): UseHandResult {
  const [state, setState] = useState(() => createInitialHandState(serverHand))
  const [drawn, setDrawn] = useState<DrawnHighlight | null>(null)
  const previous = useRef(serverHand)

  // Every socket snapshot includes our hand, even when only the board changed.
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = serverHand
    if (arraysEqual(before, serverHand)) return
    setDrawn((current) => nextDrawnHighlight(current, before, serverHand))
    setState((current) => syncHandState(current, serverHand))
  }, [serverHand])

  useEffect(() => {
    if (!drawn) return
    const timer = window.setTimeout(
      () => setDrawn((current) => (current === drawn ? null : current)),
      DRAWN_HIGHLIGHT_MS,
    )
    return () => window.clearTimeout(timer)
  }, [drawn])

  const orderedHand = useMemo(
    () => computeOrderedHand(state.manualOrder, serverHand, state.sortMode),
    [state, serverHand],
  )
  const sortRank = useCallback(
    () => setState((current) => applySortMode(current, serverHand, 'rank')),
    [serverHand],
  )
  const sortSuit = useCallback(
    () => setState((current) => applySortMode(current, serverHand, 'suit')),
    [serverHand],
  )
  const reorder = useCallback(
    (from: number, to: number) =>
      setState((current) => applyManualReorder(current, serverHand, from, to)),
    [serverHand],
  )
  return {
    orderedHand,
    sortMode: state.sortMode,
    sortRank,
    sortSuit,
    reorder,
    drawnId: drawn?.id ?? null,
  }
}
