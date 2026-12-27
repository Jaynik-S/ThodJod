import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { suit, type Action, type RoomView } from '@thodjod/shared'
import { HandCardFaceArt } from './CardArt'
import { CARD_HEIGHT, CARD_WIDTH, suitInfo } from './model'
import { livePlay, revealPlay } from './playMotion'
import { DRAWN_HIGHLIGHT_MS } from './useHand'
import styles from './PlayEffects.module.css'

type CardRefs = RefObject<Map<number, HTMLButtonElement>>
type Flight = { id: number; from: DOMRect; index: number; spread: number }

function FlyingCard({
  flight,
  board,
  land,
}: {
  flight: Flight
  board: CardRefs
  land: (id: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { id, from, index, spread } = flight
  useLayoutEffect(() => {
    const card = ref.current!
    const start = performance.now() + index * 85
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame: number
    function step(now: number) {
      const t = Math.max(0, (now - start) / 850)
      // Read the current button, including scroll, scale, and any intervening
      // split or join. Only the decorative copy moves outside the table.
      const to = board.current.get(id)?.getBoundingClientRect()
      if (!to || t >= 1 || motion.matches) {
        land(id)
        return
      }
      const p = t * t * (3 - 2 * t)
      const lift = Math.sin(Math.PI * t)
      const width = from.width + (to.width - from.width) * p + 12 * lift
      const x = from.left + (to.left - from.left) * p + spread * 42 * lift
      // A distant target can start thousands of pixels outside the viewport.
      // Aim toward its edge until the scroll brings the real position into view.
      const targetY = Math.max(-CARD_HEIGHT, Math.min(window.innerHeight, to.top))
      const y = from.top + (targetY - from.top) * p - 32 * lift
      card.style.transform = `translate3d(${x}px,${y}px,0) rotate(${spread * 7 * lift}deg) scale(${width / CARD_WIDTH})`
      card.style.opacity = String(Math.min(1, t * 14))
      frame = requestAnimationFrame(step)
    }
    step(performance.now())
    return () => cancelAnimationFrame(frame)
  }, [board, id, from, index, spread, land])

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-flight={id}
      className={styles.flight}
      style={{
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        color: suitInfo(suit(id)).isRed ? 'var(--red)' : 'var(--ink)',
      }}
    >
      <HandCardFaceArt cardId={id} />
    </div>
  )
}

function seatOrigin(player: string, local: boolean) {
  const seat = document.querySelector(`header [data-avatar-player="${CSS.escape(player)}"]`)
  const rect = seat?.getBoundingClientRect()
  const x = local || !rect ? window.innerWidth / 2 : rect.left + rect.width / 2
  const y = local ? window.innerHeight - CARD_HEIGHT : (rect?.top ?? 0)
  return new DOMRect(Math.max(0, Math.min(window.innerWidth - 44, x - 22)), y, 44, 60)
}

export function usePlayEffects(
  room: RoomView,
  send: (action: Action) => void,
  hand: CardRefs,
  board: CardRefs,
  viewport: RefObject<HTMLDivElement | null>,
  dragging: boolean,
  locating: boolean,
) {
  const previous = useRef<RoomView | null>(null)
  const origins = useRef(new Map<number, DOMRect>())
  const timers = useRef(new Set<number>())
  const [flights, setFlights] = useState<Flight[]>([])
  const [landed, setLanded] = useState<number[]>([])
  const [destination, setDestination] = useState<number[]>([])
  const revealed = useRef<number[]>([])

  // Capture the real hand positions before the server removes the cards.
  // Nothing is shown until the corresponding public board update arrives.
  const play = useCallback(
    (action: Action) => {
      const ids =
        action.type === 'meld' ? action.cards : action.type === 'play' ? [action.card] : []
      origins.current.clear()
      for (const id of ids) {
        const rect = hand.current.get(id)?.getBoundingClientRect()
        if (rect) origins.current.set(id, rect)
      }
      send(action)
    },
    [hand, send],
  )

  const land = useCallback((id: number) => {
    setFlights((current) => current.filter((f) => f.id !== id))
    setLanded((current) => [...current, id])
    const timer = window.setTimeout(() => {
      timers.current.delete(timer)
      setLanded((current) => current.filter((card) => card !== id))
    }, DRAWN_HIGHLIGHT_MS)
    timers.current.add(timer)
  }, [])

  useLayoutEffect(() => {
    const pending = timers.current
    return () => {
      for (const timer of pending) window.clearTimeout(timer)
    }
  }, [])

  useLayoutEffect(() => {
    const update = livePlay(previous.current, room)
    previous.current = room
    if (!update) return
    const { player, cards } = update
    setDestination(cards)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cards.forEach(land)
      return
    }
    const local = player === room.me
    const seat = seatOrigin(player, local)
    const next = cards.map((id, index) => ({
      id,
      index,
      from: local ? (origins.current.get(id) ?? seat) : seat,
      spread: index - (cards.length - 1) / 2,
    }))
    setFlights((current) => [...current, ...next])
  }, [room, land])

  useLayoutEffect(() => {
    // The viewport sizes the board. Its parent owns both scroll axes.
    const scroller = viewport.current?.parentElement
    if (!scroller || dragging || revealed.current === destination) return
    revealed.current = destination
    if (locating || !destination.length) return
    const targets = destination.flatMap(
      (id) => board.current.get(id)?.getBoundingClientRect() ?? [],
    )
    if (targets.length) {
      return revealPlay(
        scroller,
        targets,
        window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      )
    }
  }, [board, destination, dragging, locating, viewport])

  return {
    play,
    landed,
    arriving: flights.map((flight) => flight.id),
    layer: flights.map((flight) => (
      <FlyingCard key={flight.id} flight={flight} board={board} land={land} />
    )),
  }
}
