import { rank, suit, type Action, type Group, type RoomView } from '@thodjod/shared'

export const BOARD_WIDTH = 1360
export const BOARD_MIN_HEIGHT = 500
export const CARD_WIDTH = 70
export const CARD_HEIGHT = 94
export const CARD_STEP = 27
export const MAX_BOARD_X = BOARD_WIDTH - CARD_WIDTH // 1290
export const MAX_BOARD_Y = 30000
export const MIN_BOARD_SCALE = 0.48
export const DRAG_THRESHOLD_PX = 6

export type SuitKey = 'S' | 'H' | 'C' | 'D'

export interface SuitInfo {
  readonly key: SuitKey
  readonly name: 'spades' | 'hearts' | 'clubs' | 'diamonds'
  readonly symbol: '♠' | '♥' | '♣' | '♦'
  readonly isRed: boolean
}

const SUIT_INFO: readonly SuitInfo[] = [
  { key: 'S', name: 'spades', symbol: '♠', isRed: false },
  { key: 'H', name: 'hearts', symbol: '♥', isRed: true },
  { key: 'C', name: 'clubs', symbol: '♣', isRed: false },
  { key: 'D', name: 'diamonds', symbol: '♦', isRed: true },
] as const

export function rankLabel(r: number): string {
  if (r === 1) return 'A'
  if (r === 11) return 'J'
  if (r === 12) return 'Q'
  if (r === 13) return 'K'
  return String(r)
}

export function suitInfo(s: number): SuitInfo {
  return SUIT_INFO[((s % 4) + 4) % 4]!
}

export function cardShortLabel(id: number): string {
  return `${rankLabel(rank(id))}${suitInfo(suit(id)).symbol}`
}

export function cardAriaLabel(id: number): string {
  const r = rank(id)
  const rName =
    r === 1 ? 'Ace' : r === 11 ? 'Jack' : r === 12 ? 'Queen' : r === 13 ? 'King' : String(r)
  return `${rName} of ${suitInfo(suit(id)).name}`
}

export function groupHeight(cardCount: number): number {
  return CARD_HEIGHT + Math.max(0, cardCount - 1) * CARD_STEP
}

export function computeBoardLogicalHeight(
  board: readonly Group[],
  bottomPad = 48,
  minHeight = BOARD_MIN_HEIGHT,
): number {
  let maxBottom = minHeight
  for (const g of board) {
    const bottom = g.y + groupHeight(g.cards.length) + bottomPad
    if (bottom > maxBottom) maxBottom = bottom
  }
  return Math.ceil(maxBottom)
}

export function computeBoardScale(containerWidth: number, minScale = MIN_BOARD_SCALE): number {
  if (!Number.isFinite(containerWidth) || containerWidth <= 0) return 1
  return Math.max(minScale, containerWidth / BOARD_WIDTH)
}

export function clientToBoard(
  clientX: number,
  clientY: number,
  boardRect: { left: number; top: number; width: number },
): { x: number; y: number } {
  const scale = boardRect.width > 0 ? boardRect.width / BOARD_WIDTH : 1
  return {
    x: (clientX - boardRect.left) / scale,
    y: (clientY - boardRect.top) / scale,
  }
}

export function clampBoardPosition(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.min(MAX_BOARD_X, Math.max(0, Math.round(x))),
    y: Math.min(MAX_BOARD_Y, Math.max(0, Math.round(y))),
  }
}

/**
 * Computes deliberate insertion index (0..group.cards.length) for a vertical stack
 * given a logical Y coordinate on the board.
 *
 * - Top strip upper zone -> 0 (prepend)
 * - Middle seams -> 1..N-1 (insert between adjacent cards)
 * - Bottom card main body and below -> N (append)
 */
export function computeInsertionIndex(group: Pick<Group, 'y' | 'cards'>, logicalY: number): number {
  const n = group.cards.length
  if (n === 0) return 0
  const relY = logicalY - group.y
  if (n === 1) {
    return relY < 36 ? 0 : 1
  }
  if (relY < 16) return 0
  for (let i = 1; i < n - 1; i++) {
    if (relY < i * CARD_STEP + 16) return i
  }
  const lastTop = (n - 1) * CARD_STEP
  if (relY < lastTop + 18) return n - 1
  return n
}

export function insertionLineY(cardCount: number, index: number): number {
  if (index <= 0) return 0
  if (index >= cardCount) return groupHeight(cardCount)
  return index * CARD_STEP
}

export interface DropTarget {
  readonly group: Group
  readonly groupId: number
  readonly index: number
}

function distToRect(
  px: number,
  py: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
): number {
  const dx = px < left ? left - px : px > right ? px - right : 0
  const dy = py < top ? top - py : py > bottom ? py - bottom : 0
  return Math.hypot(dx, dy)
}

/**
 * Forgiving drop target search for board groups.
 * Prefers direct interior hits; otherwise selects the closest group within the padded halo.
 */
export function findDropTargetGroup(
  board: readonly Group[],
  pointerX: number,
  pointerY: number,
  options?: {
    excludeGroupId?: number
    padX?: number
    padY?: number
  },
): DropTarget | null {
  const padX = options?.padX ?? 16
  const padY = options?.padY ?? 18
  const excludeGroupId = options?.excludeGroupId

  let best: { group: Group; dist: number; centerDist: number } | null = null

  for (const g of board) {
    if (g.cards.length === 0) continue
    const groupId = g.cards[0]!
    if (excludeGroupId !== undefined && groupId === excludeGroupId) continue

    const left = g.x
    const right = g.x + CARD_WIDTH
    const top = g.y
    const bottom = g.y + groupHeight(g.cards.length)

    if (pointerX < left - padX || pointerX > right + padX) continue
    if (pointerY < top - padY || pointerY > bottom + padY) continue

    const dist = distToRect(pointerX, pointerY, left, top, right, bottom)
    const centerDist = Math.hypot(
      pointerX - (left + CARD_WIDTH / 2),
      pointerY - (top + (bottom - top) / 2),
    )

    if (
      !best ||
      dist < best.dist - 0.5 ||
      (Math.abs(dist - best.dist) <= 0.5 && centerDist < best.centerDist)
    ) {
      best = { group: g, dist, centerDist }
    }
  }

  if (!best) return null
  return {
    group: best.group,
    groupId: best.group.cards[0]!,
    index: computeInsertionIndex(best.group, pointerY),
  }
}

export interface BoardDragResolutionInput {
  board: readonly Group[]
  sourceGroupId: number
  cardId: number
  cardIndex: number
  pointerX: number
  pointerY: number
  dropTopLeftX: number
  dropTopLeftY: number
}

/**
 * Resolves a board suffix drag release into a `move` action (join another group,
 * deliberate reorder on same group, or free placement / split) or `null` if no-op.
 */
export function resolveBoardDragDrop(
  input: BoardDragResolutionInput,
): Extract<Action, { type: 'move' }> | null {
  const {
    board,
    sourceGroupId,
    cardId,
    cardIndex,
    pointerX,
    pointerY,
    dropTopLeftX,
    dropTopLeftY,
  } = input
  const sourceGroup = board.find((g) => g.cards[0] === sourceGroupId)
  if (!sourceGroup) return null

  const otherTarget = findDropTargetGroup(board, pointerX, pointerY, {
    excludeGroupId: sourceGroupId,
  })
  if (otherTarget) {
    return {
      type: 'move',
      card: cardId,
      to: otherTarget.groupId,
      index: otherTarget.index,
      x: 0,
      y: 0,
    }
  }

  const origX = sourceGroup.x
  const origY = sourceGroup.y + cardIndex * CARD_STEP
  const dx = Math.abs(dropTopLeftX - origX)
  const dy = Math.abs(dropTopLeftY - origY)

  // Moving the whole group back to practically the same spot is a no-op
  if (cardIndex === 0 && dx < 6 && dy < 6) {
    return null
  }

  // Splitting a suffix: if released right back on top of its own origin without moving out, cancel
  if (cardIndex > 0) {
    const insideOwnX = pointerX >= sourceGroup.x - 10 && pointerX <= sourceGroup.x + CARD_WIDTH + 10
    const ownBottom = sourceGroup.y + groupHeight(sourceGroup.cards.length)
    const insideOwnY = pointerY >= sourceGroup.y - 12 && pointerY <= ownBottom + 12

    if (insideOwnX && insideOwnY) {
      const targetIdx = computeInsertionIndex(sourceGroup, pointerY)
      // Deliberate reorder upward inside the same group (e.g. moving suffix before card 0)
      if (targetIdx < cardIndex && dy >= 14) {
        return {
          type: 'move',
          card: cardId,
          to: sourceGroupId,
          index: targetIdx,
          x: 0,
          y: 0,
        }
      }
      if (dx < 26 && dy < 22) {
        return null
      }
    }
  }

  const clamped = clampBoardPosition(dropTopLeftX, dropTopLeftY)
  return {
    type: 'move',
    card: cardId,
    to: null,
    index: 0,
    x: clamped.x,
    y: clamped.y,
  }
}

/**
 * Resolves a single-card drag from the hand onto the board.
 * Single cards must land on an existing group (server `play` requires `to: number`).
 */
export function resolveHandPlayDrop(
  board: readonly Group[],
  cardId: number,
  pointerX: number,
  pointerY: number,
): Extract<Action, { type: 'play' }> | null {
  const target = findDropTargetGroup(board, pointerX, pointerY)
  if (!target) return null
  return {
    type: 'play',
    card: cardId,
    to: target.groupId,
    index: target.index,
  }
}

/**
 * Finds a clean nearby non-overlapping free position for click/tap "Split off"
 * so users never have to hunt for empty space even with 20+ stacks on the board.
 */
export function findOpenSplitPosition(
  board: readonly Group[],
  sourceGroup: Group,
  cardIndex: number,
): { x: number; y: number } {
  const splitCount = Math.max(1, sourceGroup.cards.length - cardIndex)
  const splitH = groupHeight(splitCount)
  const baseY = Math.max(0, sourceGroup.y + cardIndex * CARD_STEP)

  const overlaps = (x: number, y: number): boolean => {
    const pad = 10
    for (const g of board) {
      const gh = groupHeight(g.cards.length)
      if (
        x < g.x + CARD_WIDTH + pad &&
        x + CARD_WIDTH + pad > g.x &&
        y < g.y + gh + pad &&
        y + splitH + pad > g.y
      ) {
        return true
      }
    }
    return false
  }

  const candidates: Array<{ x: number; y: number }> = [
    { x: sourceGroup.x + CARD_WIDTH + 22, y: baseY },
    { x: sourceGroup.x - CARD_WIDTH - 22, y: baseY },
    { x: sourceGroup.x + CARD_WIDTH + 22, y: sourceGroup.y },
    { x: sourceGroup.x - CARD_WIDTH - 22, y: sourceGroup.y },
    { x: sourceGroup.x, y: sourceGroup.y + groupHeight(sourceGroup.cards.length) + 24 },
  ]

  for (const c of candidates) {
    const clamped = clampBoardPosition(c.x, c.y)
    if (!overlaps(clamped.x, clamped.y)) return clamped
  }

  for (let row = 0; row < 12; row++) {
    const y = 24 + row * 120
    for (let x = 24; x <= MAX_BOARD_X - 24; x += 92) {
      if (!overlaps(x, y)) return { x, y }
    }
  }

  return clampBoardPosition(sourceGroup.x + CARD_WIDTH + 24, baseY)
}

/**
 * Synchronizes local hand display order with authoritative server hand IDs,
 * preserving manual ordering for retained cards and appending newly dealt/drawn cards.
 */
export function syncHandOrder(
  prevOrder: readonly number[],
  serverHand: readonly number[],
): number[] {
  const serverSet = new Set(serverHand)
  const kept: number[] = []
  const seen = new Set<number>()

  for (const id of prevOrder) {
    if (serverSet.has(id) && !seen.has(id)) {
      kept.push(id)
      seen.add(id)
    }
  }
  for (const id of serverHand) {
    if (!seen.has(id)) {
      kept.push(id)
      seen.add(id)
    }
  }
  return kept
}

// Physical suit IDs are ♠ ♥ ♣ ♦. Only the hand display uses ♦ ♥ ♣ ♠.
const handSuitOrder = [3, 1, 2, 0] as const
const suitPriority = (id: number) => handSuitOrder[suit(id)]!

export function sortHandByRank(hand: readonly number[]): number[] {
  return [...hand].sort((a, b) => rank(a) - rank(b) || suitPriority(a) - suitPriority(b) || a - b)
}

export function sortHandBySuit(hand: readonly number[]): number[] {
  return [...hand].sort((a, b) => suitPriority(a) - suitPriority(b) || rank(a) - rank(b) || a - b)
}

export function reorderHand(hand: readonly number[], fromIndex: number, toIndex: number): number[] {
  if (fromIndex < 0 || fromIndex >= hand.length) return [...hand]
  const clampedTarget = Math.max(0, Math.min(hand.length - 1, toIndex))
  if (fromIndex === clampedTarget) return [...hand]
  const next = [...hand]
  const [moved] = next.splice(fromIndex, 1)
  next.splice(clampedTarget, 0, moved!)
  return next
}

export function toggleHandSelection(selected: readonly number[], cardId: number): number[] {
  return selected.includes(cardId) ? selected.filter((id) => id !== cardId) : [...selected, cardId]
}

export interface HandLayout {
  readonly cardWidth: number
  readonly cardHeight: number
  readonly step: number
  readonly startX: number
}

export function computeHandLayout(
  count: number,
  stageWidth: number,
  stageHeight: number,
): HandLayout {
  const safeW = Math.max(240, stageWidth)
  const availH = Math.max(84, stageHeight - 8)
  const maxCardW = Math.min(94, Math.max(56, Math.floor(availH * (100 / 140))))

  if (count <= 1) {
    const cardWidth = maxCardW
    return {
      cardWidth,
      cardHeight: Math.round(cardWidth * 1.4),
      step: cardWidth,
      startX: Math.max(0, (safeW - cardWidth) / 2),
    }
  }

  const prefGap = Math.max(6, Math.min(18, Math.round(safeW * 0.014)))
  const prefTotal = count * maxCardW + (count - 1) * prefGap
  if (prefTotal <= safeW) {
    const step = maxCardW + prefGap
    return {
      cardWidth: maxCardW,
      cardHeight: Math.round(maxCardW * 1.4),
      step,
      startX: (safeW - prefTotal) / 2,
    }
  }

  const minCardW = safeW < 680 ? 54 : 68
  const tightGap = 6
  const fitW = Math.floor((safeW - (count - 1) * tightGap) / count)
  if (fitW >= minCardW) {
    const cardWidth = Math.min(fitW, maxCardW)
    const step = cardWidth + tightGap
    const total = cardWidth + (count - 1) * step
    return {
      cardWidth,
      cardHeight: Math.round(cardWidth * 1.4),
      step,
      startX: Math.max(0, (safeW - total) / 2),
    }
  }

  const cardWidth = minCardW
  const step = Math.max(22, (safeW - cardWidth) / (count - 1))
  const total = cardWidth + (count - 1) * step
  return {
    cardWidth,
    cardHeight: Math.round(cardWidth * 1.4),
    step,
    // Leave room for the first card's selection outline and drawn ring when scrolling.
    startX: total > safeW + 1 ? 6 : Math.max(0, (safeW - total) / 2),
  }
}

export function computeHandReorderIndex(
  pointerRelX: number,
  count: number,
  layout: HandLayout,
): number {
  if (count <= 1) return 0
  const raw = Math.round((pointerRelX - layout.startX - layout.cardWidth / 2) / layout.step)
  return Math.max(0, Math.min(count - 1, raw))
}

export const LOW_TIME_THRESHOLD_MS = 10_000

export function formatDuration(ms: number, mode: 'countdown' | 'elapsed'): string {
  const safeMs = Math.max(0, ms)
  const totalSec = mode === 'countdown' ? Math.ceil(safeMs / 1000) : Math.floor(safeMs / 1000)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export function isTimerTicking(game: RoomView['game'], timer: RoomView['timer']): boolean {
  if (!game || game.active === null) return false
  return (timer.mode !== 'off' && game.deadline !== null) || game.skipAt !== null
}

export interface TimerDisplayState {
  readonly visible: boolean
  readonly mode: RoomView['timer']['mode']
  readonly remainingMs: number
  readonly overtimeMs: number
  readonly isLowTime: boolean
  readonly isOvertime: boolean
  readonly shouldPulse: boolean
  readonly strongWarning: boolean
  readonly hostSkipReady: boolean
  readonly level: 'normal' | 'low' | 'overtime'
  readonly label: string
  readonly skipRemainingMs: number | null
  readonly skipLabel: string | null
}

export function computeTimerState(
  game: NonNullable<RoomView['game']>,
  timer: RoomView['timer'],
  nowMs: number,
): TimerDisplayState {
  const skipRemainingMs =
    game.active !== null && game.skipAt !== null ? Math.max(0, game.skipAt - nowMs) : null
  const skipLabel =
    skipRemainingMs !== null
      ? skipRemainingMs <= 0
        ? 'Skipping…'
        : `Skipping in ${formatDuration(skipRemainingMs, 'countdown')}`
      : null

  // A disconnected seat has a separate skip deadline and won't auto-draw.
  const offlineAuto = timer.mode === 'auto' && skipRemainingMs !== null
  if (game.active === null || timer.mode === 'off' || game.deadline === null || offlineAuto) {
    return {
      visible: skipLabel !== null,
      mode: timer.mode,
      remainingMs: 0,
      overtimeMs: 0,
      isLowTime: false,
      isOvertime: false,
      shouldPulse: false,
      strongWarning: false,
      hostSkipReady: false,
      level: 'normal',
      label: '',
      skipRemainingMs,
      skipLabel,
    }
  }

  const remainingMs = game.deadline - nowMs
  const isOvertime = remainingMs <= 0
  const overtimeMs = isOvertime ? Math.abs(remainingMs) : 0
  const isLowTime = !isOvertime && remainingMs <= LOW_TIME_THRESHOLD_MS
  const level: TimerDisplayState['level'] = isOvertime ? 'overtime' : isLowTime ? 'low' : 'normal'
  const shouldPulse = isLowTime || isOvertime
  const strongWarning = isOvertime
  const hostSkipReady = isOvertime && timer.mode === 'grace'

  let label: string
  if (isOvertime) {
    if (timer.mode === 'auto') {
      label =
        overtimeMs >= 1000 ? `Auto-draw +${formatDuration(overtimeMs, 'elapsed')}` : 'Auto-drawing…'
    } else {
      label = `Overtime +${formatDuration(overtimeMs, 'elapsed')}`
    }
  } else {
    label = formatDuration(remainingMs, 'countdown')
  }

  return {
    visible: true,
    mode: timer.mode,
    remainingMs,
    overtimeMs,
    isLowTime,
    isOvertime,
    shouldPulse,
    strongWarning,
    hostSkipReady,
    level,
    label,
    skipRemainingMs,
    skipLabel,
  }
}

export function canHostSkipTurn(
  room: RoomView,
  timerState: TimerDisplayState,
  pending: boolean,
): boolean {
  return (
    room.game !== null &&
    room.game.active !== null &&
    room.me === room.host &&
    timerState.hostSkipReady &&
    !pending
  )
}

export interface ControlsState {
  readonly isMyTurn: boolean
  readonly canManipulate: boolean
  readonly canDraw: boolean
  readonly canUndo: boolean
  readonly canReset: boolean
  readonly canPlayMeld: boolean
  readonly showPlayMeld: boolean
}

export function getControlsState(
  room: RoomView,
  pending: boolean,
  selectedHand: readonly number[],
  isMeldFn: (cards: number[]) => boolean,
): ControlsState {
  const game = room.game
  const isMyTurn = game !== null && game.active === room.me
  const canManipulate = isMyTurn && !pending
  const showPlayMeld = selectedHand.length === 3
  const meldLegal = showPlayMeld && game !== null && game.valid && isMeldFn([...selectedHand])

  return {
    isMyTurn,
    canManipulate,
    canDraw: canManipulate && game !== null && game.pileCount > 0,
    canUndo: canManipulate && game !== null && game.canUndo,
    canReset: canManipulate && game !== null && game.dirty,
    canPlayMeld: canManipulate && meldLegal,
    showPlayMeld,
  }
}
