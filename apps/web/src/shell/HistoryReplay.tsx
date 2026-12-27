import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import type { RoomView, TurnReplay } from '@thodjod/shared'
import { computeTimerState } from '../table/model'
import { Playback } from './Playback'
import styles from './MissReview.module.css'

export type LoadReplay = (turn: number) => Promise<TurnReplay | null>

export function HistoryReplay({
  room,
  clockOffset,
  turn,
  text,
  load,
  onBack,
  onClose,
}: {
  room: RoomView
  clockOffset: number
  turn: number
  text: string
  load: LoadReplay
  onBack: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const opened = useRef(room.game!.turn)
  const [result, setResult] = useState<TurnReplay | null>()
  const game = room.game!
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useLayoutEffect(() => {
    if (game.active === room.me && game.turn !== opened.current) onClose()
  }, [game.turn, game.active, room.me, onClose])
  useEffect(() => {
    let current = true
    load(turn)
      .catch(() => null)
      .then((data) => {
        if (current) setResult(data)
      })
    return () => {
      current = false
    }
  }, [load, turn])

  return (
    <dialog
      ref={ref}
      className={styles.review}
      aria-label="Turn replay"
      onCancel={onBack}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.stopPropagation()
      }}
    >
      <div className={styles.head}>
        <button onClick={onBack}>
          <ArrowLeft size={17} />
          History
        </button>
        <h1>Turn {turn} replay</h1>
        <button className={styles.exit} onClick={onClose}>
          {game.active ? 'Live table' : 'Back to table'} <X size={16} />
        </button>
      </div>
      <div className={styles.nav}>
        <strong>{text}</strong>
        {game.active && <LiveStatus room={room} offset={clockOffset} />}
      </div>
      {result ? (
        <Playback replay={result} autoPlay />
      ) : (
        <div role="status" className={styles.message}>
          {result === undefined ? 'Loading replay…' : 'Replay unavailable. Try again from History.'}
        </div>
      )}
    </dialog>
  )
}

function LiveStatus({ room, offset }: { room: RoomView; offset: number }) {
  const game = room.game!
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [])
  const clock = computeTimerState(game, room.timer, now + offset)
  const player = room.players.find((p) => p.id === game.active)
  return (
    <span className={styles.muted}>
      Live · {game.active === room.me ? 'Your turn' : player?.name}
      {clock.visible && <b role="timer"> · {clock.skipLabel || clock.label}</b>}
    </span>
  )
}
