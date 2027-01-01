import { PlayerAvatar } from '../shell/PlayerAvatar'
import { isMeld, sortMeld } from '@thodjod/game-engine'
import { rank, suit, type Action, type Group, type RoomView } from '@thodjod/shared'
import { ArrowUp, Check, Crown, Scissors, X } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { BoardCardBodyArt, HandCardFaceArt, SuitIcon } from './CardArt'
import { computeCompactHandLayout } from './compactHandLayout'
import type { HandDisplay } from './handDisplays'
import {
  BOARD_WIDTH,
  CARD_HEIGHT,
  CARD_STEP,
  CARD_WIDTH,
  DRAG_THRESHOLD_PX,
  cardAriaLabel,
  cardShortLabel,
  clampBoardPosition,
  clientToBoard,
  computeBoardLogicalHeight,
  computeBoardScale,
  computeHandLayout,
  computeHandReorderIndex,
  computeInsertionIndex,
  findDropTargetGroup,
  findOpenSplitPosition,
  getControlsState,
  groupHeight,
  insertionLineY,
  rankLabel,
  resolveBoardDragDrop,
  resolveHandPlayDrop,
  suitInfo,
  toggleHandSelection,
  type DropTarget,
} from './model'
import { SpectatorHands } from './SpectatorHands'
import { HandSpotlight } from './HandSpotlight'
import styles from './Table.module.css'
import { TurnRail } from './TurnRail'
import { HandSort } from './HandSort'
import { useHand } from './useHand'
import { useHandSpotlight } from './useHandSpotlight'
import { useBoardSelection } from './useBoardSelection'
import selectionStyles from './BoardSelection.module.css'
import compactStyles from './CompactHand.module.css'
import handStyles from './Hand.module.css'
import historyStyles from '../shell/History.module.css'
import { usePlayEffects } from './usePlayEffects'
import playStyles from './PlayEffects.module.css'
import { playSound } from '../sound/audio'

export interface TableProps {
  room: RoomView
  send: (action: Action) => void
  pending: boolean
  clockOffset: number
  location: { cards: number[]; message: string } | null
  connected: boolean
  handDisplay: HandDisplay
}

interface SelectedBoardState {
  cardId: number
  groupId: number
  cardIndex: number
}

interface BoardDragState {
  kind: 'board'
  pointerId: number
  cardId: number
  groupId: number
  cardIndex: number
  cards: number[]
  startClientX: number
  startClientY: number
  clientX: number
  clientY: number
  offsetX: number
  offsetY: number
  active: boolean
  hoverTarget: DropTarget | null
}

interface HandDragState {
  kind: 'hand'
  pointerId: number
  cardId: number
  startIndex: number
  cardWidth: number
  cardHeight: number
  startClientX: number
  startClientY: number
  clientX: number
  clientY: number
  offsetX: number
  offsetY: number
  active: boolean
  mode: 'reorder' | 'play'
  reorderIndex: number
  hoverTarget: DropTarget | null
}

type DragState = BoardDragState | HandDragState

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
}

function safeAnimate(
  el: Element | null | undefined,
  frames: Keyframe[],
  options: KeyframeAnimationOptions,
): void {
  if (!el || prefersReducedMotion() || typeof el.animate !== 'function') return
  try {
    el.animate(frames, options)
  } catch {
    // Ignore unsupported animation environments
  }
}

function CardsCountIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      aria-hidden="true"
    >
      <rect x="9" y="4" width="11" height="15" rx="2" transform="rotate(9 14.5 11.5)" />
      <path
        d="M7.5 18.2 5.4 18.7A1.8 1.8 0 0 1 3.3 17.3L1.7 7.1A1.8 1.8 0 0 1 3.1 5L8.2 4.1"
        strokeLinecap="round"
      />
    </svg>
  )
}

function IndexFace({ card }: { card: number }) {
  return (
    <span className={compactStyles.indexCardContent}>
      <strong className={compactStyles.indexRank}>{rankLabel(rank(card))}</strong>
      <SuitIcon suitKey={suitInfo(suit(card)).key} className={compactStyles.indexSuit} />
    </span>
  )
}

export function Table({
  room,
  send,
  pending,
  clockOffset,
  location,
  connected,
  handDisplay,
}: TableProps) {
  const located = location?.cards
  const game = room.game
  const isCompact = handDisplay !== 'classic'
  function handClass(name: string) {
    return isCompact ? styles[name] + ' ' + compactStyles[name] : styles[name]
  }
  const isFloatingBackdrop =
    !game?.spectatorHands && (handDisplay === 'island' || handDisplay === 'fan')

  const { orderedHand, sortMode, sortRank, sortSuit, reorder, drawnId } = useHand(game?.hand ?? [])
  const [selectedHand, setSelectedHand] = useState<number[]>([])
  const [selectedBoard, setSelectedBoard] = useState<SelectedBoardState | null>(null)
  const [clickHoverTarget, setClickHoverTarget] = useState<{
    groupId: number
    index: number
  } | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [boardViewportWidth, setBoardViewportWidth] = useState<number>(BOARD_WIDTH)
  const [handStageSize, setHandStageSize] = useState<{ width: number; height: number }>({
    width: 1200,
    height: 148,
  })
  const [railWidth, setRailWidth] = useState(1440)

  const boardViewportRef = useRef<HTMLDivElement | null>(null)
  const boardRef = useRef<HTMLDivElement | null>(null)
  const handRailRef = useRef<HTMLElement | null>(null)
  const handStageRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const suppressClickRef = useRef<boolean>(false)
  const prevBoardCoordsRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const prevHandLeftRef = useRef<Map<number, number>>(new Map())
  const boardCardElsRef = useRef<Map<number, HTMLButtonElement>>(new Map())
  const handCardElsRef = useRef<Map<number, HTMLButtonElement>>(new Map())
  const { play, landed, arriving, layer } = usePlayEffects(
    room,
    send,
    handCardElsRef,
    boardCardElsRef,
    boardViewportRef,
    drag !== null,
    Boolean(located?.length),
  )

  const isMyTurn = Boolean(game && game.active === room.me)
  const phase = useHandSpotlight(
    isMyTurn && game ? game.turn : null,
    game?.turnStartedAt,
    clockOffset,
    connected,
    handRailRef,
  )

  dragRef.current = drag

  const board = game?.board ?? []
  const handSet = useMemo(() => new Set(orderedHand), [orderedHand])
  const activeSelectedHand = useMemo(
    () => selectedHand.filter((id) => handSet.has(id)),
    [selectedHand, handSet],
  )

  const controls = useMemo(
    () => getControlsState(room, pending, activeSelectedHand, (cards) => isMeld(sortMeld(cards))),
    [room, pending, activeSelectedHand],
  )

  const clearSelection = useCallback(() => {
    setSelectedHand([])
    setSelectedBoard(null)
    setClickHoverTarget(null)
  }, [])
  const {
    selection,
    clear: clearStacks,
    handlers,
  } = useBoardSelection(
    boardRef,
    board,
    controls.canManipulate && !drag,
    room.version,
    clearSelection,
    send,
  )

  // Validate selectedBoard against current board and turn authority
  const activeSelectedBoard = useMemo<SelectedBoardState | null>(() => {
    if (!controls.canManipulate || !selectedBoard) return null
    for (const g of board) {
      const idx = g.cards.indexOf(selectedBoard.cardId)
      if (idx !== -1) {
        return {
          cardId: selectedBoard.cardId,
          groupId: g.cards[0]!,
          cardIndex: idx,
        }
      }
    }
    return null
  }, [controls.canManipulate, selectedBoard, board])

  const boardScale = useMemo(() => computeBoardScale(boardViewportWidth), [boardViewportWidth])
  const logicalBoardHeight = useMemo(() => computeBoardLogicalHeight(board), [board])
  const compactRailHeight = handStageSize.height + (handDisplay === 'island' ? 9 : 0)
  const compactLayout = useMemo(
    () =>
      isCompact
        ? computeCompactHandLayout(handDisplay, orderedHand.length, railWidth, compactRailHeight)
        : null,
    [isCompact, handDisplay, orderedHand.length, railWidth, compactRailHeight],
  )
  const handLayout = useMemo(
    () =>
      compactLayout ??
      computeHandLayout(orderedHand.length, handStageSize.width, handStageSize.height),
    [compactLayout, orderedHand.length, handStageSize.width, handStageSize.height],
  )

  const handWidth = handLayout.step * (orderedHand.length - 1) + handLayout.cardWidth
  const overlaps = isCompact && handLayout.step < handLayout.cardWidth
  const handScrolls =
    compactLayout !== null
      ? compactLayout.scrollable
      : orderedHand.length > 0 && handWidth > handStageSize.width + 1

  // Observe board viewport width, hand stage & hand rail dimensions
  useEffect(() => {
    const vp = boardViewportRef.current
    const hs = handStageRef.current
    const hr = handRailRef.current
    if (typeof ResizeObserver === 'undefined') return

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === vp) {
          setBoardViewportWidth(entry.contentRect.width)
        } else if (entry.target === hs) {
          setHandStageSize({
            width: entry.contentRect.width,
            height: entry.contentRect.height,
          })
        } else if (entry.target === hr) {
          setRailWidth(entry.contentRect.width)
        }
      }
    })
    if (vp) ro.observe(vp)
    if (hs) ro.observe(hs)
    if (hr && isCompact) ro.observe(hr)
    return () => ro.disconnect()
  }, [isCompact, !!game?.spectatorHands])

  useEffect(() => {
    if (drawnId === null) return
    handCardElsRef.current.get(drawnId)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [drawnId])

  useEffect(() => {
    if (!located?.length) return
    boardCardElsRef.current.get(located[0])?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
      behavior: prefersReducedMotion() ? 'instant' : 'smooth',
    })
  }, [located])

  // Cancel stale board actions on a turn change, but let an unaffected hand
  // reorder finish before the board scrolls to an opponent's play.
  useEffect(() => {
    setDrag((current) =>
      current?.kind === 'hand' &&
      current.mode === 'reorder' &&
      game?.active &&
      orderedHand[current.startIndex] === current.cardId
        ? current
        : null,
    )
    setSelectedBoard(null)
    setClickHoverTarget(null)
  }, [game?.turn, game?.active])

  // Escape cancels active selection or drag
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrag(null)
        clearStacks()
        clearSelection()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [clearSelection, clearStacks])

  // WAAPI FLIP animation when board cards reposition, split, or join
  useLayoutEffect(() => {
    const nextCoords = new Map<number, { x: number; y: number }>()
    for (const g of board) {
      for (let i = 0; i < g.cards.length; i++) {
        nextCoords.set(g.cards[i]!, { x: g.x, y: g.y + i * CARD_STEP })
      }
    }

    const prev = prevBoardCoordsRef.current
    if (prev.size > 0 && !prefersReducedMotion()) {
      for (const [cardId, pos] of nextCoords) {
        const el = boardCardElsRef.current.get(cardId)
        if (!el) continue
        const old = prev.get(cardId)
        if (old) {
          const dx = old.x - pos.x
          const dy = old.y - pos.y
          if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) {
            safeAnimate(
              el,
              [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0px, 0px)' }],
              { duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
            )
          }
        }
      }
    }

    prevBoardCoordsRef.current = nextCoords
  }, [board])

  // WAAPI FLIP animation when hand cards are sorted or manually reordered
  useLayoutEffect(() => {
    const nextLefts = new Map<number, number>()
    for (let i = 0; i < orderedHand.length; i++) {
      nextLefts.set(orderedHand[i]!, handLayout.startX + i * handLayout.step)
    }

    const prev = prevHandLeftRef.current
    if (prev.size > 0 && !dragRef.current?.active && !prefersReducedMotion()) {
      for (const [cardId, left] of nextLefts) {
        const oldLeft = prev.get(cardId)
        if (oldLeft !== undefined && Math.abs(oldLeft - left) > 2) {
          const el = handCardElsRef.current.get(cardId)
          safeAnimate(el, [{ translate: `${oldLeft - left}px 0` }, { translate: '0 0' }], {
            duration: 180,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          })
        }
      }
    }
    prevHandLeftRef.current = nextLefts
  }, [orderedHand, handLayout.startX, handLayout.step])

  // Pointer drag lifecycle (window listeners attached only while dragging / press tracking)
  const dragPendingOrActive = drag !== null

  useEffect(() => {
    if (!dragPendingOrActive) return

    const onPointerMove = (e: PointerEvent) => {
      const current = dragRef.current
      if (!current || e.pointerId !== current.pointerId) return

      const dist = Math.hypot(e.clientX - current.startClientX, e.clientY - current.startClientY)
      const isNowActive = current.active || dist >= DRAG_THRESHOLD_PX
      if (!isNowActive) return

      if (!current.active) {
        playSound('pick')
        if (current.kind === 'board') {
          setSelectedBoard(null)
        }
      }

      if (current.kind === 'board') {
        const boardEl = boardRef.current
        let hoverTarget: DropTarget | null = null
        if (boardEl) {
          const rect = boardEl.getBoundingClientRect()
          const logical = clientToBoard(e.clientX, e.clientY, rect)
          hoverTarget = findDropTargetGroup(board, logical.x, logical.y, {
            excludeGroupId: current.groupId,
          })
        }
        setDrag({
          ...current,
          active: true,
          clientX: e.clientX,
          clientY: e.clientY,
          hoverTarget,
        })
      } else {
        const handRailRect = handRailRef.current?.getBoundingClientRect()
        const overBoard =
          controls.canManipulate && handRailRect !== undefined && e.clientY < handRailRect.top + 8
        if (overBoard && boardRef.current) {
          const rect = boardRef.current.getBoundingClientRect()
          const logical = clientToBoard(e.clientX, e.clientY, rect)
          const hoverTarget = findDropTargetGroup(board, logical.x, logical.y)
          setDrag({
            ...current,
            active: true,
            clientX: e.clientX,
            clientY: e.clientY,
            mode: 'play',
            hoverTarget,
          })
        } else {
          const stageRect = handStageRef.current?.getBoundingClientRect()
          const relX = stageRect
            ? e.clientX - stageRect.left + (handStageRef.current?.scrollLeft ?? 0)
            : 0
          const reorderIndex = computeHandReorderIndex(relX, orderedHand.length, handLayout)
          setDrag({
            ...current,
            active: true,
            clientX: e.clientX,
            clientY: e.clientY,
            mode: 'reorder',
            reorderIndex,
            hoverTarget: null,
          })
        }
      }
    }

    const finishDrag = (e: PointerEvent, cancelled: boolean) => {
      const current = dragRef.current
      if (!current || e.pointerId !== current.pointerId) return

      setDrag(null)

      if (!current.active) {
        return
      }

      // Suppress the synthetic trailing click event after a real drag
      suppressClickRef.current = true
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 0)

      if (cancelled) return

      if (current.kind === 'board') {
        if (!controls.canManipulate || !boardRef.current) return
        const rect = boardRef.current.getBoundingClientRect()
        const pointerLogical = clientToBoard(e.clientX, e.clientY, rect)
        const topLeftLogical = clientToBoard(
          e.clientX - current.offsetX,
          e.clientY - current.offsetY,
          rect,
        )

        const action = resolveBoardDragDrop({
          board,
          sourceGroupId: current.groupId,
          cardId: current.cardId,
          cardIndex: current.cardIndex,
          pointerX: pointerLogical.x,
          pointerY: pointerLogical.y,
          dropTopLeftX: topLeftLogical.x,
          dropTopLeftY: topLeftLogical.y,
        })

        if (action) {
          playSound('move')
          send(action)
        } else {
          const sourceEl = boardCardElsRef.current.get(current.cardId)
          safeAnimate(sourceEl, [{ transform: 'scale(1.04)' }, { transform: 'scale(1)' }], {
            duration: 150,
            easing: 'ease-out',
          })
        }
      } else {
        if (current.mode === 'play' && controls.canManipulate && boardRef.current) {
          const rect = boardRef.current.getBoundingClientRect()
          const pointerLogical = clientToBoard(e.clientX, e.clientY, rect)
          const action = resolveHandPlayDrop(
            board,
            current.cardId,
            pointerLogical.x,
            pointerLogical.y,
          )
          if (action) {
            setSelectedHand((prev) => prev.filter((id) => id !== current.cardId))
            play(action)
          } else {
            playSound('invalid')
            const sourceEl = handCardElsRef.current.get(current.cardId)
            safeAnimate(
              sourceEl,
              [{ transform: 'translateY(-10px)' }, { transform: 'translateY(0px)' }],
              { duration: 170, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
            )
          }
        } else {
          if (current.reorderIndex !== current.startIndex) {
            playSound('move')
            reorder(current.startIndex, current.reorderIndex)
          }
        }
      }
    }

    const onPointerUp = (e: PointerEvent) => finishDrag(e, false)
    const onPointerCancel = (e: PointerEvent) => finishDrag(e, true)

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
    }
  }, [
    dragPendingOrActive,
    board,
    controls.canManipulate,
    orderedHand,
    handLayout,
    reorder,
    send,
    play,
  ])

  // Start pointer press on a board card
  const handleBoardCardPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>, group: Group, cardId: number, cardIndex: number) => {
      if (e.button !== 0 || !controls.canManipulate) return
      const rect = e.currentTarget.getBoundingClientRect()
      setDrag({
        kind: 'board',
        pointerId: e.pointerId,
        cardId,
        groupId: group.cards[0]!,
        cardIndex,
        cards: group.cards.slice(cardIndex),
        startClientX: e.clientX,
        startClientY: e.clientY,
        clientX: e.clientX,
        clientY: e.clientY,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top,
        active: false,
        hoverTarget: null,
      })
    },
    [controls.canManipulate],
  )

  // Start pointer press on a hand card
  const handleHandCardPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>, cardId: number, index: number) => {
      if (e.button !== 0) return
      const rect = e.currentTarget.getBoundingClientRect()
      setDrag({
        kind: 'hand',
        pointerId: e.pointerId,
        cardId,
        startIndex: index,
        cardWidth: rect.width,
        cardHeight: rect.height,
        startClientX: e.clientX,
        startClientY: e.clientY,
        clientX: e.clientX,
        clientY: e.clientY,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top,
        active: false,
        mode: 'reorder',
        reorderIndex: index,
        hoverTarget: null,
      })
    },
    [],
  )

  // Click/tap handler for hand cards (multiselect)
  const handleHandCardClick = useCallback(
    (cardId: number) => {
      if (suppressClickRef.current) return
      clearStacks()
      setSelectedBoard(null)
      setClickHoverTarget(null)
      if (!activeSelectedHand.includes(cardId)) {
        playSound('pick')
      }
      setSelectedHand((prev) => toggleHandSelection(prev, cardId))
    },
    [clearStacks, activeSelectedHand],
  )

  // Explicit prepend / append click handler on target group
  const commitPlacementOntoGroup = useCallback(
    (targetGroupId: number, index: number) => {
      if (!controls.canManipulate) return
      if (activeSelectedHand.length === 1) {
        const card = activeSelectedHand[0]!
        setSelectedHand([])
        setClickHoverTarget(null)
        play({ type: 'play', card, to: targetGroupId, index })
        return
      }
      if (activeSelectedBoard && activeSelectedBoard.groupId !== targetGroupId) {
        const card = activeSelectedBoard.cardId
        setSelectedBoard(null)
        setClickHoverTarget(null)
        playSound('move')
        send({ type: 'move', card, to: targetGroupId, index, x: 0, y: 0 })
      }
    },
    [controls.canManipulate, activeSelectedHand, activeSelectedBoard, send, play],
  )

  // Click/tap handler for board cards (select suffix, join, or play single hand card)
  const handleBoardCardClick = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>, group: Group, cardId: number, cardIndex: number) => {
      e.stopPropagation()
      if (suppressClickRef.current || !controls.canManipulate) return
      clearStacks()

      const targetGroupId = group.cards[0]!
      const computeClickIndex = (): number => {
        if (e.detail === 0 || !boardRef.current) {
          return cardIndex === 0 && group.cards.length > 1 ? 0 : group.cards.length
        }
        const rect = boardRef.current.getBoundingClientRect()
        const logical = clientToBoard(e.clientX, e.clientY, rect)
        return computeInsertionIndex(group, logical.y)
      }

      // Single hand card selected -> play onto this board group at deliberate index
      if (activeSelectedHand.length === 1) {
        commitPlacementOntoGroup(targetGroupId, computeClickIndex())
        return
      }

      // Board suffix already selected -> join onto another group, or switch/cancel on same group
      if (activeSelectedBoard) {
        if (activeSelectedBoard.cardId === cardId) {
          setSelectedBoard(null)
          setClickHoverTarget(null)
          return
        }
        if (activeSelectedBoard.groupId === targetGroupId) {
          playSound('pick')
          setSelectedBoard({ cardId, groupId: targetGroupId, cardIndex })
          return
        }
        commitPlacementOntoGroup(targetGroupId, computeClickIndex())
        return
      }

      // Otherwise select board card / suffix for click-to-move or split
      playSound('pick')
      setSelectedHand([])
      setClickHoverTarget(null)
      setSelectedBoard({ cardId, groupId: targetGroupId, cardIndex })
    },
    [
      controls.canManipulate,
      activeSelectedHand,
      activeSelectedBoard,
      commitPlacementOntoGroup,
      clearStacks,
    ],
  )

  // Click empty clay board while a board suffix is selected -> free placement at clicked position
  const handleBoardBackgroundClick = useCallback(
    (e: ReactMouseEvent<HTMLDivElement>) => {
      if (
        suppressClickRef.current ||
        !controls.canManipulate ||
        !activeSelectedBoard ||
        !boardRef.current
      )
        return
      if (e.target !== boardRef.current) return

      const rect = boardRef.current.getBoundingClientRect()
      const logical = clientToBoard(e.clientX, e.clientY, rect)
      const pos = clampBoardPosition(logical.x - CARD_WIDTH / 2, logical.y - 14)

      const card = activeSelectedBoard.cardId
      setSelectedBoard(null)
      setClickHoverTarget(null)
      playSound('move')
      send({ type: 'move', card, to: null, index: 0, x: pos.x, y: pos.y })
    },
    [controls.canManipulate, activeSelectedBoard, send],
  )

  // Click/tap "Split off" helper button when a non-first board card is selected
  const handleSplitSelectedOff = useCallback(() => {
    if (!controls.canManipulate || !activeSelectedBoard || activeSelectedBoard.cardIndex === 0)
      return
    const sourceGroup = board.find((g) => g.cards[0] === activeSelectedBoard.groupId)
    if (!sourceGroup) return
    const pos = findOpenSplitPosition(board, sourceGroup, activeSelectedBoard.cardIndex)
    const card = activeSelectedBoard.cardId
    setSelectedBoard(null)
    setClickHoverTarget(null)
    playSound('move')
    send({ type: 'move', card, to: null, index: 0, x: pos.x, y: pos.y })
  }, [controls.canManipulate, activeSelectedBoard, board, send])

  // Hover tracking during click-placement mode for crisp insertion line preview
  const isClickPlacementMode =
    controls.canManipulate &&
    !drag?.active &&
    (activeSelectedBoard !== null || activeSelectedHand.length === 1)

  const handleGroupPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>, group: Group) => {
      if (!isClickPlacementMode || !boardRef.current) return
      const groupId = group.cards[0]!
      if (activeSelectedBoard && activeSelectedBoard.groupId === groupId) return
      const rect = boardRef.current.getBoundingClientRect()
      const logical = clientToBoard(e.clientX, e.clientY, rect)
      const index = computeInsertionIndex(group, logical.y)
      setClickHoverTarget((prev) =>
        prev && prev.groupId === groupId && prev.index === index ? prev : { groupId, index },
      )
    },
    [isClickPlacementMode, activeSelectedBoard],
  )

  const handleGroupPointerLeave = useCallback((groupId: number) => {
    setClickHoverTarget((prev) => (prev?.groupId === groupId ? null : prev))
  }, [])

  const handlePlayMeld = useCallback(() => {
    if (!controls.canPlayMeld) return
    const cards = [...activeSelectedHand]
    setSelectedHand([])
    play({ type: 'meld', cards })
  }, [controls.canPlayMeld, activeSelectedHand, play])

  const handleDraw = useCallback(() => {
    if (!controls.canDraw) return
    setSelectedBoard(null)
    setClickHoverTarget(null)
    send({ type: 'draw' })
  }, [controls.canDraw, send])

  const handleUndo = useCallback(() => {
    if (!controls.canUndo) return
    setSelectedBoard(null)
    setClickHoverTarget(null)
    send({ type: 'undo' })
  }, [controls.canUndo, send])

  const handleReset = useCallback(() => {
    if (!controls.canReset) return
    setSelectedBoard(null)
    setClickHoverTarget(null)
    send({ type: 'reset' })
  }, [controls.canReset, send])

  if (!game) return null

  const mePlayer = room.players.find((p) => p.id === room.me)
  // Determine currently active drop/insertion preview on any board group
  const activeInsertion: { groupId: number; index: number } | null =
    drag?.active && drag.hoverTarget
      ? { groupId: drag.hoverTarget.groupId, index: drag.hoverTarget.index }
      : isClickPlacementMode
        ? clickHoverTarget
        : null

  const selectedBoardGroup = activeSelectedBoard
    ? board.find((g) => g.cards[0] === activeSelectedBoard.groupId)
    : undefined
  const selectedBoardCount =
    selectedBoardGroup && activeSelectedBoard
      ? selectedBoardGroup.cards.length - activeSelectedBoard.cardIndex
      : 0

  const isDraggingActive = Boolean(drag?.active || selection?.delta)

  return (
    <div
      className={[
        styles.root,
        isDraggingActive ? styles.rootDragging : '',
        isFloatingBackdrop ? compactStyles.rootBackdrop : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* ========================================================
          Central Clay Table
          ======================================================== */}
      <section
        className={[styles.tableArea, isFloatingBackdrop ? compactStyles.tableAreaTransparent : '']
          .filter(Boolean)
          .join(' ')}
        aria-label="Game table"
      >
        <TurnRail
          room={room}
          send={send}
          pending={pending}
          clockOffset={clockOffset}
          canDraw={controls.canDraw}
          canReset={controls.canReset}
          canUndo={controls.canUndo}
          onDraw={handleDraw}
          onReset={handleReset}
          onUndo={handleUndo}
        />

        <div
          className={`${styles.boardScroll} ${isMyTurn ? styles.boardScrollOwnTurn : ''} ${selectionStyles.surface}`}
          data-selecting={selection?.box ? true : undefined}
          data-moving={selection?.delta ? true : undefined}
          {...handlers}
          onContextMenu={(e) => {
            if (controls.canManipulate && e.button === 2) e.preventDefault()
          }}
        >
          <div className={styles.boardViewport} ref={boardViewportRef}>
            <div
              className={styles.boardScaler}
              style={{
                width: Math.round(BOARD_WIDTH * boardScale),
                height: Math.round(logicalBoardHeight * boardScale),
              }}
            >
              <div
                ref={boardRef}
                data-testid="board"
                className={`${styles.board} ${activeSelectedBoard ? styles.boardPlaceActive : ''}`}
                style={{
                  width: BOARD_WIDTH,
                  height: logicalBoardHeight,
                  transform: `scale(${boardScale})`,
                }}
                onClick={handleBoardBackgroundClick}
                aria-label="Card table play area"
                title={controls.canManipulate ? 'Right-drag to select whole stacks' : undefined}
              >
                {selection?.box && (
                  <div
                    className={selectionStyles.marquee}
                    style={selection.box}
                    aria-hidden="true"
                  />
                )}
                {board.map((group) => {
                  const groupId = group.cards[0]
                  if (groupId === undefined) return null
                  const h = groupHeight(group.cards.length)
                  const valid = isMeld(group.cards)
                  const isTarget = activeInsertion?.groupId === groupId
                  const stackSelected = selection?.ids.has(groupId)
                  const delta = stackSelected && selection?.delta
                  const canReceiveClickPlace =
                    isClickPlacementMode &&
                    (!activeSelectedBoard || activeSelectedBoard.groupId !== groupId)

                  return (
                    <div
                      key={groupId}
                      data-group={groupId}
                      data-stack-selected={stackSelected || undefined}
                      data-invalid={valid ? undefined : 'true'}
                      className={`${styles.group} ${!valid ? styles.groupInvalid : ''} ${isTarget ? styles.groupTarget : ''}`}
                      style={{
                        left: group.x,
                        top: group.y,
                        height: h,
                        transform: delta ? `translate(${delta.dx}px, ${delta.dy}px)` : undefined,
                      }}
                      onPointerMove={(e) => handleGroupPointerMove(e, group)}
                      onPointerLeave={() => handleGroupPointerLeave(groupId)}
                    >
                      {group.cards.map((cardId, cardIndex) => {
                        const isFirst = cardIndex === 0
                        const isLast = cardIndex === group.cards.length - 1
                        const r = rank(cardId)
                        const s = suitInfo(suit(cardId))
                        const isGhostSource =
                          drag?.active === true &&
                          drag.kind === 'board' &&
                          drag.groupId === groupId &&
                          cardIndex >= drag.cardIndex
                        const isSelectedSuffix =
                          activeSelectedBoard !== null &&
                          activeSelectedBoard.groupId === groupId &&
                          cardIndex >= activeSelectedBoard.cardIndex
                        const isSelectedFirst =
                          isSelectedSuffix && activeSelectedBoard?.cardIndex === cardIndex
                        const showPlay =
                          !located?.includes(cardId) && !isSelectedSuffix && !isGhostSource

                        return (
                          <button
                            key={cardId}
                            type="button"
                            ref={(el) => {
                              if (el) boardCardElsRef.current.set(cardId, el)
                              else boardCardElsRef.current.delete(cardId)
                            }}
                            data-card={cardId}
                            data-located={located?.includes(cardId) || undefined}
                            aria-label={`${cardAriaLabel(cardId)}${!valid ? ', incomplete set' : ''}`}
                            aria-pressed={stackSelected || isSelectedSuffix || undefined}
                            disabled={!controls.canManipulate}
                            className={[
                              styles.boardCard,
                              showPlay && arriving.includes(cardId) ? playStyles.arriving : '',
                              located?.includes(cardId) ? historyStyles.located : '',
                              controls.canManipulate ? styles.boardCardInteractive : '',
                              isFirst ? styles.boardCardFirst : '',
                              isLast ? styles.boardCardLast : '',
                              s.isRed ? styles.red : '',
                              isSelectedSuffix ? styles.boardCardSelected : '',
                              isSelectedFirst ? styles.boardCardSelectedFirst : '',
                              isGhostSource ? styles.boardCardGhostSource : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            style={{ top: cardIndex * CARD_STEP }}
                            onPointerDown={(e) =>
                              handleBoardCardPointerDown(e, group, cardId, cardIndex)
                            }
                            onClick={(e) => handleBoardCardClick(e, group, cardId, cardIndex)}
                          >
                            {showPlay && landed.includes(cardId) && (
                              <span
                                aria-hidden="true"
                                data-landed
                                className={`${handStyles.drawn} ${playStyles.glow}`}
                              />
                            )}
                            <span className={styles.boardStrip}>
                              <span>{rankLabel(r)}</span>
                              <SuitIcon suitKey={s.key} className={styles.boardStripSuit} />
                            </span>
                            {isLast && (
                              <span className={styles.boardBody}>
                                <BoardCardBodyArt cardId={cardId} />
                              </span>
                            )}
                          </button>
                        )
                      })}

                      {/* Quiet invalid marker (bottom-right terracotta '!' badge matching 04-Sandalwood) */}
                      {!valid && (
                        <span
                          className={styles.invalidBadge}
                          aria-label="Invalid set"
                          title="Incomplete or invalid set"
                        >
                          !
                        </span>
                      )}

                      {/* Deliberate insertion line during drag or click-placement hover */}
                      {isTarget && activeInsertion && (
                        <span
                          className={styles.insertionBar}
                          style={{ top: insertionLineY(group.cards.length, activeInsertion.index) }}
                          aria-hidden="true"
                        />
                      )}

                      {/* Deliberate prepend/append click caps when a card/suffix is selected */}
                      {canReceiveClickPlace && (
                        <>
                          <button
                            type="button"
                            className={`${styles.edgeCap} ${styles.edgeCapTop}`}
                            aria-label={`Prepend to ${cardShortLabel(groupId)} stack`}
                            onClick={(e) => {
                              e.stopPropagation()
                              commitPlacementOntoGroup(groupId, 0)
                            }}
                          >
                            Top
                          </button>
                          <button
                            type="button"
                            className={`${styles.edgeCap} ${styles.edgeCapBottom}`}
                            aria-label={`Append to ${cardShortLabel(groupId)} stack`}
                            onClick={(e) => {
                              e.stopPropagation()
                              commitPlacementOntoGroup(groupId, group.cards.length)
                            }}
                          >
                            End
                          </button>
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          Bottom Hand Rail (with Hand Spotlight on own turn)
          ======================================================== */}
      {game.spectatorHands ? (
        <SpectatorHands room={room} message={location?.message} />
      ) : (
        <section
          className={[
            styles.handRail,
            phase === 'spotlight' ? styles.handRailSpotlight : '',
            isCompact ? compactStyles.rail : '',
            isCompact ? compactStyles[handDisplay] : '',
          ]
            .filter(Boolean)
            .join(' ')}
          data-hand-display={handDisplay}
          data-turn-cue={isMyTurn ? phase : undefined}
          style={
            compactLayout
              ? ({
                  '--compact-gutter-left': `${compactLayout.gutterLeft}px`,
                  '--compact-gutter-right': `${compactLayout.gutterRight}px`,
                } as CSSProperties)
              : undefined
          }
          ref={handRailRef}
          aria-label="Your hand"
        >
          <HandSpotlight phase={phase} />
          <div className={isCompact ? compactStyles.railHeader : styles.handHeader}>
            {/* Left: Local player avatar, name & card count (classic only) */}
            {!isCompact && (
              <div
                className={styles.meBlock}
                aria-current={game.active === room.me ? 'step' : undefined}
              >
                <div className={styles.avatar} aria-hidden="true">
                  {mePlayer && <PlayerAvatar player={mePlayer} />}
                  {mePlayer && mePlayer.id === room.host && (
                    <span className={styles.hostCrown} title="Host">
                      <Crown size={10} strokeWidth={2.4} />
                    </span>
                  )}
                </div>
                <div className={styles.meText}>
                  <div className={styles.meName}>
                    <span>{mePlayer?.name ?? 'You'}</span>
                    <span className={styles.youTag}>(You)</span>
                  </div>
                  <div className={styles.meMeta}>
                    <CardsCountIcon />
                    <span>
                      {orderedHand.length} {orderedHand.length === 1 ? 'card' : 'cards'}
                      {mePlayer?.rank !== null && mePlayer?.rank !== undefined
                        ? ` · #${mePlayer.rank}`
                        : ''}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {location && (
              <span
                className={handClass('locateNotice')}
                data-busy={Boolean(activeSelectedHand.length || activeSelectedBoard || selection)}
                role="status"
              >
                {location.message}
              </span>
            )}

            {/* Center / Contextual: Selection indicator & 3-card Play / Split off controls */}
            <div className={handClass('selectionBar')} role="status" aria-live="polite">
              {selection && selection.ids.size > 0 && (
                <span className={handClass('selText')}>
                  <span>
                    {selection.ids.size} {selection.ids.size === 1 ? 'stack' : 'stacks'} selected
                  </span>
                  <button
                    type="button"
                    className={handClass('clearBtn')}
                    onClick={clearStacks}
                    aria-label="Clear stack selection"
                  >
                    <X size={14} strokeWidth={2.4} />
                  </button>
                </span>
              )}
              {activeSelectedHand.length > 0 && (
                <>
                  <span className={handClass('selText')}>
                    <span>{activeSelectedHand.length} selected</span>
                    <button
                      type="button"
                      className={handClass('clearBtn')}
                      onClick={clearSelection}
                      aria-label="Clear selection"
                      title="Clear selection"
                    >
                      <X size={14} strokeWidth={2.4} />
                    </button>
                  </span>
                  {controls.showPlayMeld && (
                    <button
                      type="button"
                      className={handClass('playMeldBtn')}
                      onClick={handlePlayMeld}
                      disabled={!controls.canPlayMeld}
                    >
                      <ArrowUp size={15} strokeWidth={2.4} aria-hidden="true" />
                      <span>Play</span>
                    </button>
                  )}
                </>
              )}

              {activeSelectedHand.length === 0 && activeSelectedBoard && (
                <>
                  <span className={handClass('selText')}>
                    <span>
                      {selectedBoardCount} {selectedBoardCount === 1 ? 'card' : 'cards'} picked
                    </span>
                    <button
                      type="button"
                      className={handClass('clearBtn')}
                      onClick={clearSelection}
                      aria-label="Cancel selection"
                      title="Cancel selection"
                    >
                      <X size={14} strokeWidth={2.4} />
                    </button>
                  </span>
                  {activeSelectedBoard.cardIndex > 0 && (
                    <button
                      type="button"
                      className={handClass('splitActionBtn')}
                      onClick={handleSplitSelectedOff}
                    >
                      <Scissors size={13} strokeWidth={2.2} aria-hidden="true" />
                      <span>Split off</span>
                    </button>
                  )}
                </>
              )}
            </div>

            <HandSort
              key={handDisplay}
              display={handDisplay}
              sortMode={sortMode}
              sortRank={sortRank}
              sortSuit={sortSuit}
            />
          </div>

          {/* Hand Cards Stage */}
          <div
            className={[
              styles.handStage,
              isCompact ? compactStyles.stage : '',
              overlaps ? compactStyles.overlap : '',
              handScrolls
                ? isCompact
                  ? compactStyles.stageScrollable
                  : styles.handStageScrollable
                : '',
            ]
              .filter(Boolean)
              .join(' ')}
            ref={handStageRef}
          >
            {orderedHand.length === 0 ? (
              <div className={handClass('handEmpty')}>
                {mePlayer?.rank !== null && mePlayer?.rank !== undefined
                  ? `Finished #${mePlayer.rank}`
                  : 'No cards in hand'}
              </div>
            ) : (
              orderedHand.map((cardId, idx) => {
                const s = suitInfo(suit(cardId))
                const isSelected = activeSelectedHand.includes(cardId)
                const isGhostSource =
                  drag?.active === true && drag.kind === 'hand' && drag.cardId === cardId
                const pose = compactLayout?.cardPoses[idx]
                const left = pose ? pose.left : handLayout.startX + idx * handLayout.step
                const cardStyle: CSSProperties & { '--fan-angle'?: string } = {
                  bottom: pose?.bottom,
                  '--fan-angle': pose && handDisplay === 'fan' ? pose.angleDeg + 'deg' : undefined,
                  width: handLayout.cardWidth,
                  height: handLayout.cardHeight,
                  left,
                  zIndex:
                    (isSelected && !overlaps) || drawnId === cardId
                      ? orderedHand.length + idx + 1
                      : idx + 1,
                }
                return (
                  <button
                    key={cardId}
                    type="button"
                    ref={(el) => {
                      if (el) handCardElsRef.current.set(cardId, el)
                      else handCardElsRef.current.delete(cardId)
                    }}
                    data-card={cardId}
                    data-drawn={drawnId === cardId || undefined}
                    aria-label={cardAriaLabel(cardId)}
                    aria-pressed={isSelected}
                    className={[
                      styles.handCard,
                      isCompact ? compactStyles.handCard : '',
                      drawnId === cardId ? handStyles.drawn : '',
                      s.isRed ? styles.red : '',
                      isSelected ? styles.handCardSelected : '',
                      isSelected && isCompact ? compactStyles.handCardSelected : '',
                      isGhostSource ? styles.handCardGhostSource : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={cardStyle}
                    onPointerDown={(e) => handleHandCardPointerDown(e, cardId, idx)}
                    onClick={() => handleHandCardClick(cardId)}
                  >
                    {handDisplay === 'index' ? (
                      <IndexFace card={cardId} />
                    ) : (
                      <HandCardFaceArt cardId={cardId} />
                    )}
                    {isSelected && (
                      <span className={handClass('handCheckBadge')} aria-hidden="true">
                        <Check size={13} strokeWidth={3} />
                      </span>
                    )}
                  </button>
                )
              })
            )}

            {/* Match the leading inset at the far end of the horizontal scroll range. */}
            {handScrolls && (
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: 0,
                  width: compactLayout
                    ? compactLayout.contentWidth
                    : handWidth + 2 * handLayout.startX,
                  height: 1,
                  pointerEvents: 'none',
                }}
              />
            )}

            {/* Reorder insertion indicator bar inside hand */}
            {drag?.active &&
              drag.kind === 'hand' &&
              drag.mode === 'reorder' &&
              orderedHand.length > 1 && (
                <span
                  className={styles.handReorderBar}
                  style={{
                    height: handLayout.cardHeight - 8,
                    bottom: compactLayout
                      ? (compactLayout.cardPoses[drag.reorderIndex]?.bottom ?? 9)
                      : undefined,
                    left:
                      drag.reorderIndex > drag.startIndex
                        ? handLayout.startX +
                          drag.reorderIndex * handLayout.step +
                          handLayout.cardWidth +
                          1
                        : handLayout.startX + drag.reorderIndex * handLayout.step - 3,
                  }}
                  aria-hidden="true"
                />
              )}
          </div>
        </section>
      )}

      {layer}

      {/* ========================================================
          Floating Drag Ghost (Fixed viewport coords, 60fps translate3d)
          ======================================================== */}
      {drag?.active &&
        (() => {
          const handScale =
            drag.kind === 'hand'
              ? drag.mode === 'play'
                ? (CARD_WIDTH * boardScale) / Math.max(1, drag.cardWidth)
                : 1.03
              : boardScale
          const tx =
            drag.kind === 'board'
              ? drag.clientX - drag.offsetX
              : drag.clientX - drag.offsetX * handScale
          const ty =
            drag.kind === 'board'
              ? drag.clientY - drag.offsetY
              : drag.clientY - drag.offsetY * handScale

          return (
            <div
              className={styles.floatingLayer}
              style={{
                transform: `translate3d(${tx}px, ${ty}px, 0) scale(${handScale})`,
              }}
              aria-hidden="true"
            >
              {drag.kind === 'board' ? (
                <div
                  className={styles.floatingGroup}
                  style={{ height: groupHeight(drag.cards.length) }}
                >
                  {drag.cards.map((cardId, i) => {
                    const isFirst = i === 0
                    const isLast = i === drag.cards.length - 1
                    const r = rank(cardId)
                    const s = suitInfo(suit(cardId))
                    return (
                      <div
                        key={cardId}
                        className={[
                          styles.boardCard,
                          isFirst ? styles.boardCardFirst : '',
                          isLast ? styles.boardCardLast : '',
                          s.isRed ? styles.red : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        style={{ top: i * CARD_STEP, height: isLast ? CARD_HEIGHT : CARD_STEP }}
                      >
                        <span className={styles.boardStrip}>
                          <span>{rankLabel(r)}</span>
                          <SuitIcon suitKey={s.key} className={styles.boardStripSuit} />
                        </span>
                        {isLast && (
                          <span className={styles.boardBody}>
                            <BoardCardBodyArt cardId={cardId} />
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div
                  className={[
                    styles.floatingHandCard,
                    suitInfo(suit(drag.cardId)).isRed ? styles.red : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    width: drag.cardWidth,
                    height:
                      handDisplay === 'index' && drag.mode === 'play'
                        ? (drag.cardWidth * CARD_HEIGHT) / CARD_WIDTH
                        : drag.cardHeight,
                  }}
                >
                  {handDisplay === 'index' && drag.mode === 'reorder' ? (
                    <IndexFace card={drag.cardId} />
                  ) : (
                    <HandCardFaceArt cardId={drag.cardId} />
                  )}
                </div>
              )}
            </div>
          )
        })()}
    </div>
  )
}
