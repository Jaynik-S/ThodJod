import type { Action, Group } from '@thodjod/shared'
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from 'react'
import { marqueeSelection, selectionDelta, type Point } from './boardSelection'
import { BOARD_WIDTH, clientToBoard, DRAG_THRESHOLD_PX } from './model'
import { playSound } from '../sound/audio'

type Gesture = {
  pointerId: number
  start: Point
  groups: Group[] | null
  clientX: number
  clientY: number
  picked: boolean
}

type Selection = {
  ids: Set<number>
  box?: ReturnType<typeof marqueeSelection>['box']
  delta?: ReturnType<typeof selectionDelta>
}

export function useBoardSelection(
  boardRef: RefObject<HTMLDivElement | null>,
  board: Group[],
  enabled: boolean,
  version: number,
  clearCards: () => void,
  send: (action: Action) => void,
) {
  const gesture = useRef<Gesture | null>(null)
  const [selection, setSelection] = useState<Selection | null>(null)
  const clear = useCallback(() => {
    gesture.current = null
    setSelection(null)
  }, [])

  // Never reuse an old selection with a fresh command version, even on the same turn.
  useLayoutEffect(clear, [clear, enabled, version])
  useLayoutEffect(() => {
    window.addEventListener('blur', clear)
    return () => window.removeEventListener('blur', clear)
  }, [clear])

  function start(e: PointerEvent<HTMLDivElement>) {
    if (!enabled || !boardRef.current || gesture.current) return
    if (e.pointerType !== 'mouse' || (e.button !== 0 && e.button !== 2)) {
      clear()
      return
    }
    let groups = null
    if (e.button === 0) {
      const id = (e.target as Element).closest<HTMLElement>('[data-group]')?.dataset.group
      if (id === undefined || !selection?.ids.has(Number(id))) {
        clear()
        return
      }
      groups = board.filter((group) => selection.ids.has(group.cards[0]))
    } else {
      clearCards()
      setSelection(null)
    }
    // Capture on the scroll surface so a release cannot trigger a card click or suffix drag.
    e.stopPropagation()
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const { clientX, clientY, pointerId } = e
    const start = clientToBoard(clientX, clientY, boardRef.current.getBoundingClientRect())
    gesture.current = { start, pointerId, groups, clientX, clientY, picked: false }
  }

  function update(e?: PointerEvent<HTMLDivElement>, finish = false) {
    const current = gesture.current
    if (!current || !boardRef.current || (e && current.pointerId !== e.pointerId)) return
    if (e) {
      current.clientX = e.clientX
      current.clientY = e.clientY
    }
    if (finish) gesture.current = null
    // Re-read the transformed surface after scrolling, including on pointerup.
    const rect = boardRef.current.getBoundingClientRect()
    const end = clientToBoard(current.clientX, current.clientY, rect)
    const { start, groups } = current
    const distance = (Math.hypot(end.x - start.x, end.y - start.y) * rect.width) / BOARD_WIDTH
    if (!groups) {
      if (distance < DRAG_THRESHOLD_PX) {
        setSelection(null)
        return
      }
      const { ids, box } = marqueeSelection(board, start, end)
      setSelection(finish ? (ids.size ? { ids } : null) : { ids, box })
      return
    }
    const ids = new Set(groups.map((group) => group.cards[0]))
    const delta = selectionDelta(groups, start, end)
    if (distance < DRAG_THRESHOLD_PX || (!delta.dx && !delta.dy)) {
      setSelection({ ids })
    } else if (finish) {
      clear()
      playSound('move')
      send({ type: 'moveGroups', groupIds: [...ids], ...delta })
    } else {
      if (!current.picked) {
        current.picked = true
        playSound('pick')
      }
      setSelection({ ids, delta })
    }
  }

  function cancel(e: PointerEvent<HTMLDivElement>) {
    if (gesture.current?.pointerId === e.pointerId) clear()
  }

  return {
    selection,
    clear,
    handlers: {
      onPointerDownCapture: start,
      onPointerMove: (e: PointerEvent<HTMLDivElement>) => update(e),
      onPointerUp: (e: PointerEvent<HTMLDivElement>) => update(e, true),
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
      onScroll: () => update(),
    },
  }
}
