import { useEffect, useState } from 'react'
import { Clock3 } from 'lucide-react'
import type { RoomView } from '@thodjod/shared'
import styles from './GameHeader.module.css'

export function formatRuntime(milliseconds: number) {
  const total = Math.max(0, Math.floor(milliseconds / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  const parts = hours ? [hours, minutes, total % 60] : [minutes, total % 60]
  return parts.map((part) => String(part).padStart(2, '0')).join(':')
}

export function GameRuntime({ room, clockOffset }: { room: RoomView; clockOffset: number }) {
  const { gameStartedAt: start, gameEndedAt: end } = room
  const running = Boolean(room.game?.active) && start !== undefined && end === undefined
  const [now, setNow] = useState(() => Date.now() + clockOffset)
  useEffect(() => {
    if (!running || start === undefined) return
    let id: number
    const update = () => {
      const current = Date.now() + clockOffset
      setNow(current)
      id = window.setTimeout(update, 1000 - ((current - start) % 1000))
    }
    update()
    return () => window.clearTimeout(id)
  }, [running, start, clockOffset])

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
