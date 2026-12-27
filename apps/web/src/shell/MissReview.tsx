import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react'
import type { MissTurn, ReviewResult, RoomView } from '@thodjod/shared'
import { Playback } from './Playback'
import { reviewReplay } from './cardSteps'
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
  const option = turn.options[index]
  const replay = useMemo(() => reviewReplay(turn.board, option), [turn.board, option])
  return (
    <Playback
      key={index}
      replay={replay}
      hand={turn.hand}
      highlight={option.highlight}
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
