import { useEffect, useState } from 'react'
import { Clock3, Timer } from 'lucide-react'
import type { RoomView } from '@thodjod/shared'
import styles from './GameHeader.module.css'

export function formatRuntime(milliseconds: number) {
  const total = Math.max(0, Math.floor(milliseconds / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  const parts = hours ? [hours, minutes, total % 60] : [minutes, total % 60]
  return parts.map((part) => String(part).padStart(2, '0')).join(':')
}

function useClock(start: number | undefined, clockOffset: number) {
  const [now, setNow] = useState(() => Date.now() + clockOffset)
  useEffect(() => {
    if (start === undefined) return
    let id: number
    const update = () => {
      const current = Date.now() + clockOffset
      setNow(current)
      id = window.setTimeout(update, 1000 - ((current - start) % 1000))
    }
    update()
    return () => window.clearTimeout(id)
  }, [start, clockOffset])

  return now
}

export function formatPlayerTime(ms: number) {
  const seconds = Math.floor(Math.max(0, ms) / 1000)
  return [Math.floor(seconds / 60), seconds % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':')
}

export function PlayerTime({
  player,
  turnStart,
  clockOffset = 0,
}: {
  player: RoomView['players'][number]
  turnStart?: number
  clockOffset?: number
}) {
  const banked = player.timeUsedMs ?? 0
  // Align ticks with cumulative whole seconds, including fractions from earlier turns.
  const now = useClock(turnStart === undefined ? undefined : turnStart - banked, clockOffset)
  const elapsed = banked + (turnStart === undefined ? 0 : Math.max(0, now - turnStart))
  const text = formatPlayerTime(elapsed)
  return (
    <time
      className={styles.playerTime}
      aria-label={`${player.name} time used: ${text}`}
      title="Total time used"
      dateTime={`PT${Math.floor(elapsed / 1000)}S`}
    >
      <Timer size={12} aria-hidden="true" />
      {text}
    </time>
  )
}

export function GameRuntime({ room, clockOffset }: { room: RoomView; clockOffset: number }) {
  const { gameStartedAt: start, gameEndedAt: end } = room
  const running = Boolean(room.game?.active) && start !== undefined && end === undefined
  const now = useClock(running ? start : undefined, clockOffset)
  const until = end ?? (running ? now : undefined)
  const elapsed = start !== undefined && until !== undefined ? Math.max(0, until - start) : null
  return (
    <span className={styles.runtime} title="Game duration">
      <Clock3 size={14} aria-hidden="true" />
      <time
        aria-label="Game duration"
        dateTime={elapsed === null ? undefined : 'PT' + Math.floor(elapsed / 1000) + 'S'}
      >
        {elapsed === null ? '--:--' : formatRuntime(elapsed)}
      </time>
    </span>
  )
}
