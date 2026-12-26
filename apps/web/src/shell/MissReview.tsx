import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Play,
  RotateCcw,
  StepForward,
  CheckCircle2,
} from 'lucide-react'
import {
  rank,
  suit,
  type MissOption,
  type MissTurn,
  type ReviewResult,
  type RoomView,
} from '@thodjod/shared'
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
import { PlayerAvatar } from './PlayerAvatar'
import styles from './MissReview.module.css'

export type LoadReview = (player: string) => Promise<ReviewResult>

export function MissReview({
  room,
  load,
  onClose,
}: {
  room: RoomView
  load: LoadReview
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [player, select] = useState(room.me)
  const live = !!room.game?.active
  const eligible = room.players.filter((p) => !live || p.count === 0)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} className={styles.review} aria-label="Miss Review" onCancel={onClose}>
      <div className={styles.head}>
        <button onClick={onClose}>
          <ArrowLeft size={17} />
          {live ? 'Spectate live' : 'Standings'}
        </button>
        <h1>Miss Review</h1>
        <div className={styles.selector}>
          <PlayerAvatar className={styles.avatar} player={eligible.find((p) => p.id === player)!} />
          <select
            aria-label="Review player"
            value={player}
            onChange={(e) => select(e.target.value)}
          >
            {eligible.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.id === room.me ? ' (You)' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>
      <PlayerReview key={player} player={player} load={load} />
    </dialog>
  )
}

function PlayerReview({ player, load }: { player: string; load: LoadReview }) {
  const [result, setResult] = useState<ReviewResult>()
  const [retry, setRetry] = useState(0)
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    let current = true
    setResult(undefined)
    load(player)
      .catch(() => ({
        ok: false as const,
        error: 'Could not load the review. Check your connection.',
      }))
      .then((r) => {
        if (current) setResult(r)
      })
    return () => {
      current = false
    }
  }, [player, load, retry])
  if (!result)
    return (
      <div className={styles.message} role="status">
        Checking drawn turns…
      </div>
    )
  if (!result.ok)
    return (
      <div className={styles.message} role="alert">
        {result.error}
        <button onClick={() => setRetry(retry + 1)}>Retry</button>
      </div>
    )
  const { turns, from } = result
  const total = turns.reduce((n, t) => n + t.options.length, 0)
  const summary =
    turns.length +
    ' missed turn' +
    (turns.length === 1 ? '' : 's') +
    ' · ' +
    total +
    ' playable option' +
    (total === 1 ? '' : 's')
  if (!turns.length)
    return (
      <div className={styles.message}>
        <CheckCircle2 size={32} />
        {from > 1 ? 'No misses recorded since turn ' + from : 'No misses — clean game!'}
      </div>
    )
  const current = turns[turn]
  return (
    <>
      <div className={styles.nav}>
        <strong>{summary}</strong>
        {from > 1 && <small>Since turn {from}</small>}
        <div className={styles.pager}>
          <button
            aria-label="Previous missed turn"
            disabled={!turn}
            onClick={() => setTurn(turn - 1)}
          >
            <ChevronLeft size={18} />
          </button>
          <span>Turn {current.turn}</span>
          {current.auto && <small>Auto-draw</small>}
          <span className={styles.muted}>
            {turn + 1} / {turns.length}
          </span>
          <button
            aria-label="Next missed turn"
            disabled={turn + 1 === turns.length}
            onClick={() => setTurn(turn + 1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <Turn key={turn} turn={current} />
    </>
  )
}

function Turn({ turn }: { turn: MissTurn }) {
  const [index, select] = useState(0)
  const n = turn.options.length
  return (
    <Playback
      key={index}
      turn={turn}
      option={turn.options[index]}
      switcher={
        <div className={styles.pager}>
          <button
            aria-label="Previous option"
            disabled={n === 1}
            onClick={() => select((index + n - 1) % n)}
          >
            <ChevronLeft size={18} />
          </button>
          <span>
            Option {index + 1} / {n}
          </span>
          <button
            aria-label="Next option"
            disabled={n === 1}
            onClick={() => select((index + 1) % n)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      }
    />
  )
}

const motion = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches

function Playback({
  turn,
  option,
  switcher,
}: {
  turn: MissTurn
  option: MissOption
  switcher: React.ReactNode
}) {
  const { cards, changed, replacements, highlight } = option
  const [phase, setPhase] = useState(0)
  const [playing, setPlaying] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const hand = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const before = useRef(new Map<string, DOMRect>())
  const original = turn.board
  const kept = original.filter((_, i) => !changed.includes(i))
  const board = phase ? [...kept, ...replacements] : original
  const held = turn.hand.filter((c) => phase !== 2 || !cards.includes(c))
  const height = computeBoardLogicalHeight(board)
  const staged = changed.length > 0
  const drop = phase === 2
  useLayoutEffect(() => {
    const el = viewport.current!
    const resize = () => setScale(Math.max(0.72, Math.min(1, (el.clientWidth - 32) / BOARD_WIDTH)))
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  function advance() {
    if (motion()) {
      for (const el of root.current!.querySelectorAll<HTMLElement>('[data-review-card]')) {
        before.current.set(el.dataset.reviewCard!, el.getBoundingClientRect())
      }
    }
    setPhase(phase === 0 && staged ? 1 : 2)
  }
  useEffect(() => {
    if (!playing) return
    if (drop) {
      setPlaying(false)
      return
    }
    const timer = setTimeout(advance, phase === 1 ? 1150 : 320)
    return () => clearTimeout(timer)
  }, [phase, playing])

  // Fly a temporary face between screen rectangles so a card can cross
  // the board's scroll boundary without clipping or touching the live table.
  useLayoutEffect(() => {
    const container = root.current!
    // Frame both ends of a shuffle together on narrow screens. Only pan
    // between stages when the source and destination cannot fit together.
    const view = viewport.current!
    const involved = [...changed.map((i) => original[i]), ...replacements]
    const focus =
      phase || !changed.length
        ? replacements.find((g) => g.cards.some((id) => cards.includes(id)))!
        : original[changed[0]]
    function center(start: number, end: number, size: number, anchor: number) {
      const middle = (end - start) * scale + 32 <= size ? (start + end) / 2 : anchor
      return middle * scale - size / 2 + 16
    }
    view.scrollLeft = center(
      Math.min(...involved.map((g) => g.x)),
      Math.max(...involved.map((g) => g.x + CARD_WIDTH)),
      view.clientWidth,
      focus.x + CARD_WIDTH / 2,
    )
    view.scrollTop = center(
      Math.min(...involved.map((g) => g.y)),
      Math.max(...involved.map((g) => g.y + groupHeight(g.cards.length))),
      view.clientHeight,
      focus.y + groupHeight(focus.cards.length) / 2,
    )
    if (!phase)
      hand
        .current!.querySelector('[data-highlight]')
        ?.scrollIntoView({ inline: 'center', block: 'nearest' })
    const cleanups: (() => void)[] = []
    for (const el of container.querySelectorAll<HTMLElement>('[data-review-card]')) {
      const id = el.dataset.reviewCard!
      const start = before.current.get(id)
      if (!start) continue
      const end = el.getBoundingClientRect()
      const dx = start.left - end.left,
        dy = start.top - end.top
      if (Math.abs(dx) + Math.abs(dy) < 1) continue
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
      })
      container.appendChild(ghost)
      el.style.visibility = 'hidden'
      const animation = ghost.animate(
        [
          {
            transform:
              'translate(' + dx + 'px,' + dy + 'px) scale(' + start.width / CARD_WIDTH + ')',
          },
          { transform: 'translate(0,0) scale(' + end.width / CARD_WIDTH + ')' },
        ],
        { duration: 540, easing: 'cubic-bezier(.22,.72,.24,1)' },
      )
      const clear = () => {
        ghost.remove()
        el.style.visibility = ''
      }
      animation.onfinish = clear
      cleanups.push(() => {
        animation.cancel()
        clear()
      })
    }
    before.current.clear()
    return () => cleanups.forEach((clear) => clear())
  }, [phase, scale])

  function reset() {
    setPlaying(false)
    setPhase(0)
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
              const involved = phase ? i >= kept.length : changed.includes(i)
              return (
                <div
                  key={i}
                  data-involved={involved || undefined}
                  data-destination={g.cards.some((c) => cards.includes(c)) || undefined}
                  className={styles.stack}
                  style={{ left: g.x, top: g.y, height: groupHeight(g.cards.length) }}
                >
                  {g.cards.map((id, j) => {
                    const incoming = cards.includes(id)
                    if (incoming && !drop) return null
                    const s = suitInfo(suit(id))
                    return (
                      <div
                        key={id}
                        className={styles.card}
                        data-review-card={id}
                        data-played={incoming || undefined}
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
      <div className={styles.hand} ref={hand} data-testid="review-hand">
        {held.map((id) => (
          <div
            className={styles.card}
            key={id}
            data-review-card={id}
            aria-label={cardShortLabel(id)}
            data-highlight={(!drop && highlight.includes(id)) || undefined}
            style={{ color: suitInfo(suit(id)).isRed ? 'var(--red)' : 'var(--ink)' }}
          >
            <HandCardFaceArt cardId={id} />
          </div>
        ))}
        {!held.length && <span>Hand empty</span>}
      </div>
      <div className={styles.controls}>
        {switcher}
        <div className={styles.caption} aria-live="polite">
          <strong>{cards.map(cardShortLabel).join('  ')}</strong>
          <span>
            {drop
              ? 'Played'
              : phase
                ? 'Ready to place'
                : cards.length === 3
                  ? 'New trio'
                  : changed.length === 1
                    ? '1 stack'
                    : changed.length + ' stacks'}
          </span>
        </div>
        <div className={styles.actions}>
          <button
            className={styles.primary}
            disabled={playing}
            onClick={() => {
              if (drop) setPhase(0)
              setPlaying(true)
            }}
          >
            <Play size={15} fill="currentColor" />
            {drop ? 'Replay' : 'Play'}
          </button>
          <button
            disabled={drop}
            onClick={() => {
              setPlaying(false)
              advance()
            }}
          >
            <StepForward size={16} />
            Step
          </button>
          <button disabled={!phase && !playing} onClick={reset}>
            <RotateCcw size={15} />
            Reset
          </button>
        </div>
      </div>
    </div>
  )
}
