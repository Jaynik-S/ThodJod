import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, RotateCcw, StepForward } from 'lucide-react'
import { rank, suit, type TurnReplay } from '@thodjod/shared'
import { BoardCardBodyArt, HandCardFaceArt, SuitIcon } from '../table/CardArt'
import {
  BOARD_WIDTH,
  CARD_STEP,
  CARD_WIDTH,
  cardShortLabel,
  computeBoardLogicalHeight,
  rankLabel,
  suitInfo,
  groupHeight,
} from '../table/model'
import table from '../table/Table.module.css'
import { moveCard, planSteps } from './cardSteps'
import styles from './MissReview.module.css'

const motion = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches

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
  const steps = useMemo(() => planSteps(replay), [replay])
  const [frame, setFrame] = useState({ board: replay.start, phase: 0 })
  const { board, phase } = frame
  const [playing, setPlaying] = useState(autoPlay)
  const done = phase === steps.length
  const current = steps[phase - 1]
  const next = steps[phase]
  const root = useRef<HTMLDivElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const handRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const before = useRef<DOMRect | null | undefined>(undefined)
  const incoming = useMemo(() => steps.filter((step) => step.played), [steps])
  const cards = incoming.map((step) => step.card)
  const played = new Set(cards.filter((id) => board.some((g) => g.cards.includes(id))))
  const held = hand?.filter((id) => !played.has(id)) ?? []
  const height = computeBoardLogicalHeight(board)
  const destination = incoming[0]?.target.cards ?? []
  const involvedCards = useMemo(
    () => new Set(replay.changes.flatMap((change) => change.added.flatMap(([, g]) => g.cards))),
    [replay],
  )
  useLayoutEffect(() => {
    const el = viewport.current!
    const resize = () => setScale(Math.max(0.72, Math.min(1, (el.clientWidth - 32) / BOARD_WIDTH)))
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  function advance() {
    if (!next) return
    const source = root.current!.querySelector<HTMLElement>(
      '[data-review-card="' + next.card + '"]',
    )
    before.current = source?.getBoundingClientRect() ?? null
    setFrame({ board: moveCard(board, next), phase: phase + 1 })
    if (phase + 1 === steps.length) setPlaying(false)
  }

  useEffect(() => {
    if (!playing || done) return
    const timer = setTimeout(advance, phase ? 1450 : 950)
    return () => clearTimeout(timer)
  }, [frame, playing, steps])

  useLayoutEffect(() => {
    const view = viewport.current!
    const active = current ?? next
    if (!active) return
    const group = board.find((g) => g.cards.includes(active.card)) ?? active.target
    const involved = board.filter((g) => g.cards.some((id) => involvedCards.has(id)))
    involved.push(group)
    const y = group.y + group.cards.indexOf(active.card) * CARD_STEP
    function center(start: number, end: number, size: number, anchor: number) {
      const middle = (end - start) * scale + 32 <= size ? (start + end) / 2 : anchor
      return middle * scale - size / 2 + 16
    }
    view.scrollLeft = center(
      Math.min(...involved.map((g) => g.x)),
      Math.max(...involved.map((g) => g.x + CARD_WIDTH)),
      view.clientWidth,
      group.x + CARD_WIDTH / 2,
    )
    view.scrollTop = center(
      Math.min(...involved.map((g) => g.y)),
      Math.max(...involved.map((g) => g.y + groupHeight(g.cards.length))),
      view.clientHeight,
      y + CARD_STEP / 2,
    )
    if (next?.played)
      handRef.current
        ?.querySelector('[data-review-card="' + next.card + '"]')
        ?.scrollIntoView({ inline: 'center', block: 'nearest' })
    if (!current) return
    const source = before.current
    before.current = undefined
    if (source === undefined || !motion()) return
    const el = view.querySelector<HTMLElement>('[data-review-card="' + current.card + '"]')!
    return animateCard(root.current!, el, source)
  }, [frame, scale])

  function restart(play: boolean) {
    setFrame({ board: replay.start, phase: 0 })
    setPlaying(play)
  }
  return (
    <div ref={root} className={styles.playback}>
      <div className={styles.viewport} ref={viewport} data-testid="review-board">
        <div
          className={styles.surface}
          style={{ width: BOARD_WIDTH * scale, height: height * scale }}
        >
          <div
            style={{
              width: BOARD_WIDTH,
              height,
              transform: 'scale(' + scale + ')',
              transformOrigin: 'top left',
            }}
          >
            {!board.length && <p className={styles.empty}>The table was empty</p>}
            {board.map((g, i) => {
              const involved = g.cards.some((id) => involvedCards.has(id))
              return (
                <div
                  key={i}
                  data-involved={involved || undefined}
                  data-destination={g.cards.some((id) => destination.includes(id)) || undefined}
                  className={styles.stack}
                  style={{ left: g.x, top: g.y, height: groupHeight(g.cards.length) }}
                >
                  {g.cards.map((id, j) => {
                    const s = suitInfo(suit(id))
                    return (
                      <div
                        key={id}
                        className={styles.card}
                        data-review-card={id}
                        data-played={played.has(id) || undefined}
                        data-current={id === current?.card || undefined}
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
          {held.map((id) => (
            <div
              className={styles.card}
              key={id}
              data-review-card={id}
              aria-label={cardShortLabel(id)}
              data-highlight={(!done && highlight.includes(id)) || undefined}
              style={{ color: suitInfo(suit(id)).isRed ? 'var(--red)' : 'var(--ink)' }}
            >
              <HandCardFaceArt cardId={id} />
            </div>
          ))}
          {!held.length && <span>Hand empty</span>}
        </div>
      )}
      <div className={styles.controls}>
        {switcher}

        <div className={styles.caption} aria-live="polite">
          <strong>
            {current
              ? cardShortLabel(current.card)
              : cards.map(cardShortLabel).join('  ') || 'Rearrangement'}
          </strong>
          <span>
            {current
              ? current.played
                ? 'Played'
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
          <button
            className={styles.primary}
            onClick={() => (done ? restart(true) : setPlaying(!playing))}
          >
            {playing ? <Pause size={15} /> : <Play size={15} fill="currentColor" />}
            {done ? 'Replay' : playing ? 'Pause' : 'Play'}
          </button>
          <button
            disabled={done}
            onClick={() => {
              setPlaying(false)
              advance()
            }}
          >
            <StepForward size={16} /> Step
          </button>
          <button disabled={!phase && !playing} onClick={() => restart(false)}>
            <RotateCcw size={15} /> Reset
          </button>
        </div>
      </div>
    </div>
  )
}

// Animate only the moving card, even when other stacks reflow or the viewport
// pans. Public plays enter from the edge without rendering anyone's hand.
function animateCard(container: HTMLElement, el: HTMLElement, start: DOMRect | null) {
  const end = el.getBoundingClientRect()
  const dx = start ? start.left - end.left : 0
  const dy = start ? start.top - end.top : 110
  const ghost = el.cloneNode(true) as HTMLElement
  ghost.removeAttribute('data-review-card')
  ghost.setAttribute('aria-hidden', 'true')
  Object.assign(ghost.style, {
    position: 'fixed',
    left: end.left + 'px',
    top: end.top + 'px',
    margin: '0',
    zIndex: '20',
    transformOrigin: 'top left',
    pointerEvents: 'none',
  })
  container.appendChild(ghost)
  el.style.visibility = 'hidden'
  const animation = ghost.animate(
    [
      {
        transform: `translate(${dx}px,${dy}px) scale(${(start?.width ?? end.width) / CARD_WIDTH})`,
        opacity: start ? 1 : 0,
      },
      { transform: `translate(0,0) scale(${end.width / CARD_WIDTH})`, opacity: 1 },
    ],
    { duration: 820, easing: 'cubic-bezier(.33,.05,.22,1)' },
  )
  const clear = () => {
    ghost.remove()
    el.style.visibility = ''
  }
  animation.onfinish = clear
  return () => {
    animation.cancel()
    clear()
  }
}
