import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, RotateCcw, StepForward } from 'lucide-react'
import { rank, suit, type TurnReplay } from '@thodjod/shared'
import { BoardCardBodyArt, HandCardFaceArt, SuitIcon } from '../table/CardArt'
import {
  BOARD_WIDTH,
  CARD_STEP,
  CARD_WIDTH,
  MIN_BOARD_SCALE,
  cardShortLabel,
  computeBoardLogicalHeight,
  computeBoardScale,
  rankLabel,
  suitInfo,
  groupHeight,
} from '../table/model'
import table from '../table/Table.module.css'
import { replayMotion, TRAVEL } from './replayMotion'
import { overlaps, planSteps } from './cardSteps'
import styles from './MissReview.module.css'

const LEAD = 380
const INTERVAL = LEAD + TRAVEL + 240

export function Playback({
  replay,
  hand,
  highlight = [],
  switcher,
  autoPlay = false,
}: {
  replay: TurnReplay
  hand?: number[]
  highlight?: number[]
  switcher?: React.ReactNode
  autoPlay?: boolean
}) {
  const { start, steps } = useMemo(() => planSteps(replay), [replay])
  const [phase, setPhase] = useState(0)
  const current = phase > 0 ? steps[phase - 1] : undefined
  const next = steps[phase]
  const board = current?.board ?? start
  const previous = steps[phase - 2]?.board ?? start
  const preview = !current && next?.board.find((g) => g.cards.includes(next.cards[0]))
  const total = steps.length * INTERVAL
  const [playing, setPlaying] = useState(autoPlay && !!total)
  const [done, setDone] = useState(!total)
  const [speed, setSpeed] = useState(1)
  const root = useRef<HTMLDivElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const handRef = useRef<HTMLDivElement>(null)
  const range = useRef<HTMLInputElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const clock = useRef({ time: 0, until: total })
  const phaseRef = useRef(0)
  phaseRef.current = phase
  const active = useRef<ReturnType<typeof replayMotion> | null>(null)
  const incoming = useMemo(() => steps.filter((step) => step.played), [steps])
  const cards = incoming.flatMap((step) => step.cards)
  const played = new Set(cards.filter((id) => board.some((g) => g.cards.includes(id))))
  const destination = incoming[0]?.target.cards ?? []
  const involvedCards = useMemo(
    () => new Set(replay.changes.flatMap((c) => c.added.flatMap(([, g]) => g.cards))),
    [replay],
  )
  // Keep a single coordinate system through every step. Unlike the live
  // table, playback needs no empty drop area below the last occupied stack.
  const height = useMemo(
    () =>
      steps.reduce(
        (max, step) => computeBoardLogicalHeight(step.board, 0, max),
        computeBoardLogicalHeight(start, 0, 1),
      ),
    [start, steps],
  )
  const scale = Math.min(
    computeBoardScale(size.width, 0),
    Math.max(MIN_BOARD_SCALE, size.height / height),
  )
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => {
      setSize({ width: contentRect.width, height: contentRect.height })
    })
    observer.observe(viewport.current!)
    return () => observer.disconnect()
  }, [])

  function seek(time: number) {
    const clamped = Math.max(0, Math.min(total, time))
    clock.current.time = clamped
    if (range.current) range.current.value = String(Math.round(clamped))
    const index = Math.max(
      0,
      Math.min(steps.length, Math.floor((clamped + INTERVAL - LEAD) / INTERVAL)),
    )
    setPhase(index)
    setDone(clamped >= total)
    if (index === phaseRef.current) {
      active.current?.seek(clamped - (index - 1) * INTERVAL - LEAD)
    }
  }

  useEffect(() => {
    if (!playing) return
    let last = performance.now(),
      frame: number
    const tick = (now: number) => {
      const { time, until } = clock.current
      const t = Math.min(until, time + Math.max(0, Math.min(now - last, 100)) * speed)
      last = now
      seek(t)
      if (t >= until) setPlaying(false)
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, speed, total, steps.length])

  useLayoutEffect(() => {
    const view = viewport.current!
    const action = current ?? next
    if (!action || !size.width) return
    // An unusually deep or wide table can exceed the visible viewport.
    // Reveal offscreen moves along both axes without disturbing normal boards.
    if (view.scrollHeight > view.clientHeight || view.scrollWidth > view.clientWidth) {
      const group = board.find((g) => g.cards.includes(action.cards[0])) ?? action.target
      const top = group.y * scale
      const bottom = top + groupHeight(group.cards.length) * scale
      const left = group.x * scale
      const right = left + CARD_WIDTH * scale
      if (top < view.scrollTop) view.scrollTop = top
      else if (bottom > view.scrollTop + size.height) view.scrollTop = bottom - size.height
      if (left < view.scrollLeft) view.scrollLeft = left
      else if (right > view.scrollLeft + size.width) view.scrollLeft = right - size.width
    }
    const rail = handRef.current
    const fromHand = current?.played ? current : next?.played ? next : null
    if (fromHand)
      rail
        ?.querySelector('[data-origin="' + fromHand.cards[0] + '"]')
        ?.scrollIntoView({ inline: 'center', block: 'nearest' })
    if (!current) return
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let lastViewScrollTop = view.scrollTop
    let lastViewScrollLeft = view.scrollLeft
    let lastRailScrollLeft = rail?.scrollLeft ?? 0
    const refresh = () => {
      active.current?.dispose()
      active.current = null
      const time = clock.current.time - (phase - 1) * INTERVAL - LEAD
      if (preference.matches) return
      active.current = replayMotion(root.current!, view, rail, previous, current, scale)
      active.current.seek(time)
    }
    const onViewScroll = () => {
      if (view.scrollTop === lastViewScrollTop && view.scrollLeft === lastViewScrollLeft) return
      lastViewScrollTop = view.scrollTop
      lastViewScrollLeft = view.scrollLeft
      refresh()
    }
    const onRailScroll = () => {
      if (!rail || rail.scrollLeft === lastRailScrollLeft) return
      lastRailScrollLeft = rail.scrollLeft
      refresh()
    }
    refresh()
    view.addEventListener('scroll', onViewScroll)
    rail?.addEventListener('scroll', onRailScroll)
    preference.addEventListener('change', refresh)
    return () => {
      view.removeEventListener('scroll', onViewScroll)
      rail?.removeEventListener('scroll', onRailScroll)
      preference.removeEventListener('change', refresh)
      active.current?.dispose()
      active.current = null
    }
  }, [phase, size, scale, steps])

  function toggle() {
    if (done) seek(0)
    clock.current.until = total
    setPlaying(!playing)
  }
  const shown = current?.cards ?? cards
  const label =
    shown.length > 4
      ? cardShortLabel(shown[0]) + '–' + cardShortLabel(shown.at(-1)!)
      : shown.map(cardShortLabel).join('  ')
  return (
    <div ref={root} className={styles.playback}>
      <div
        className={`${table.boardScroll} ${styles.viewport}`}
        ref={viewport}
        data-testid="review-board"
      >
        <div
          className={`${table.boardScaler} ${styles.surface}`}
          style={{ width: BOARD_WIDTH * scale, height: height * scale }}
        >
          <div
            className={table.board}
            style={{ width: BOARD_WIDTH, height, transform: `scale(${scale})` }}
          >
            {!board.length && !preview && <p className={styles.empty}>The table was empty</p>}
            {preview && !board.some((g) => overlaps(preview, g)) && (
              <div
                className={styles.landing}
                aria-hidden="true"
                style={{
                  left: preview.x,
                  top: preview.y,
                  height: groupHeight(preview.cards.length),
                }}
              />
            )}
            {board.map((g, i) => {
              const involved = g.cards.some((id) => involvedCards.has(id))
              const lift = !current && next ? g.cards.indexOf(next.cards[0]) : -1
              return (
                <div
                  key={i}
                  data-involved={involved || undefined}
                  data-landing={
                    g.cards.some((id) =>
                      current
                        ? current.cards.includes(id)
                        : next?.played && destination.includes(id),
                    ) || undefined
                  }
                  data-destination={g.cards.some((id) => destination.includes(id)) || undefined}
                  className={styles.stack}
                  style={{ left: g.x, top: g.y, height: groupHeight(g.cards.length) }}
                >
                  {lift >= 0 && (
                    <div
                      className={styles.lift}
                      aria-hidden="true"
                      style={{ top: lift * CARD_STEP, height: groupHeight(next.cards.length) }}
                    />
                  )}
                  {g.cards.map((id, j) => {
                    const s = suitInfo(suit(id))
                    return (
                      <div
                        key={id}
                        className={styles.card}
                        data-review-card={id}
                        data-played={played.has(id) || undefined}
                        data-current={current?.cards.includes(id) || undefined}
                        aria-label={cardShortLabel(id)}
                        style={{ top: j * CARD_STEP, color: s.isRed ? 'var(--red)' : 'var(--ink)' }}
                      >
                        <span className={table.boardStrip}>
                          {rankLabel(rank(id))}
                          <SuitIcon suitKey={s.key} className={table.boardStripSuit} />
                        </span>
                        <span className={table.boardBody}>
                          <BoardCardBodyArt cardId={id} />
                        </span>
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      </div>
      {hand && (
        <div className={styles.hand} ref={handRef} data-testid="review-hand">
          {hand.map((id) => (
            <div
              className={styles.card}
              key={id}
              data-origin={id}
              data-review-card={played.has(id) ? undefined : id}
              aria-hidden={played.has(id) || undefined}
              aria-label={cardShortLabel(id)}
              data-highlight={(!played.has(id) && !done && highlight.includes(id)) || undefined}
              data-selected={highlight.includes(id) || undefined}
              style={{ color: suitInfo(suit(id)).isRed ? 'var(--red)' : 'var(--ink)' }}
            >
              <HandCardFaceArt cardId={id} />
            </div>
          ))}
          {hand.length === played.size && <span>Hand empty</span>}
        </div>
      )}
      <input
        className={styles.timeline}
        ref={range}
        type="range"
        aria-label="Replay timeline"
        min={0}
        max={total}
        step={1}
        defaultValue={0}
        disabled={!total}
        onInput={(e) => {
          setPlaying(false)
          seek(e.currentTarget.valueAsNumber)
        }}
      />
      <div className={styles.controls}>
        {switcher}

        <div className={styles.caption} aria-live="polite">
          <strong>{label || 'Rearrangement'}</strong>
          <span>
            {current
              ? current.played
                ? 'Played'
                : current.cards.length > 1
                  ? 'Moved together'
                  : 'Moved'
              : cards.length === 3
                ? 'New trio'
                : 'Before turn'}
          </span>
          <span>
            Step {phase} of {steps.length}
          </span>
        </div>
        <div className={styles.actions}>
          <button className={styles.primary} onClick={toggle} disabled={!total}>
            {playing ? <Pause size={15} /> : <Play size={15} fill="currentColor" />}
            {done ? 'Replay' : playing ? 'Pause' : 'Play'}
          </button>
          <button
            disabled={done}
            onClick={() => {
              clock.current.until = (Math.floor(clock.current.time / INTERVAL) + 1) * INTERVAL
              setPlaying(true)
            }}
          >
            <StepForward size={16} /> Step
          </button>
          <button
            onClick={() => {
              setPlaying(false)
              seek(0)
            }}
          >
            <RotateCcw size={15} /> Reset
          </button>
          <select
            aria-label="Replay speed"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          >
            {[0.5, 1, 1.5, 2].map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  )
}
