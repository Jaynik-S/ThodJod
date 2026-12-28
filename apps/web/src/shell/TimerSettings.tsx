import { useEffect, useState } from 'react'
import { Clock } from 'lucide-react'
import type { Action, RoomView, Timer } from '@thodjod/shared'
import { MAX_TIMER_SECONDS, MIN_TIMER_SECONDS, formatDuration, formatTimerSummary } from './utils'
import styles from './TimerSettings.module.css'

const TIMER_PRESETS = [30, 60, 120, 300]

export function TimerSettings({
  room,
  send,
  pending,
  connected,
}: {
  room: RoomView
  send: (a: Action) => void
  pending: boolean
  connected: boolean
}) {
  const [enabled, setEnabled] = useState(room.timer.mode !== 'off')
  const [grace, setGrace] = useState(room.timer.mode === 'grace')
  const [secondsText, setSecondsText] = useState(String(room.timer.seconds))

  useEffect(() => {
    setEnabled(room.timer.mode !== 'off')
    setGrace(room.timer.mode === 'grace')
    setSecondsText(String(room.timer.seconds))
  }, [room.timer.mode, room.timer.seconds])

  const isHost = room.me === room.host
  const isLobby = room.game === null
  const isActiveGame = room.game !== null && room.game.active !== null
  const canEdit = isHost && (isLobby || isActiveGame)

  const nextMode: Timer['mode'] = !enabled ? 'off' : grace ? 'grace' : 'auto'

  const parsedSeconds = Number(secondsText.trim())
  const validSeconds =
    secondsText.trim() !== '' &&
    Number.isInteger(parsedSeconds) &&
    parsedSeconds >= MIN_TIMER_SECONDS &&
    parsedSeconds <= MAX_TIMER_SECONDS

  const timerDirty =
    nextMode !== room.timer.mode ||
    (enabled && validSeconds && parsedSeconds !== room.timer.seconds)

  const handleApplyTimer = () => {
    if (pending || !connected) return
    const safeSeconds = validSeconds
      ? parsedSeconds
      : Math.min(MAX_TIMER_SECONDS, Math.max(MIN_TIMER_SECONDS, room.timer.seconds))
    if (enabled && !validSeconds) return
    send({
      type: 'timer',
      timer: { seconds: safeSeconds, mode: nextMode },
    })
  }

  return (
    <section className={styles.section} aria-labelledby="timer-settings-title">
      <div className={styles.sectionHead}>
        <h3 id="timer-settings-title" className={styles.sectionTitle}>
          Turn timer
        </h3>
        {canEdit && <span className={styles.summaryBadge}>{formatTimerSummary(room.timer)}</span>}
      </div>

      {canEdit ? (
        <>
          <label className={styles.toggleRow} htmlFor="timer-enabled-toggle">
            <span className={styles.toggleText}>
              <span className={styles.toggleLabel}>Turn timer</span>
              <span className={styles.toggleHint}>
                {enabled ? 'Count down each turn.' : 'No turn time limit.'}
              </span>
            </span>
            <input
              id="timer-enabled-toggle"
              type="checkbox"
              role="switch"
              aria-label="Turn timer"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className={styles.switchInput}
            />
          </label>

          {enabled && (
            <>
              <label className={styles.toggleRow} htmlFor="timer-grace-toggle">
                <span className={styles.toggleText}>
                  <span className={styles.toggleLabel}>Grace</span>
                  <span className={styles.toggleHint}>
                    {grace
                      ? 'Play continues at zero. A host skip draws one and passes.'
                      : 'At zero, draw one card and pass the turn.'}{' '}
                    Only invalid boards reset.
                  </span>
                </span>
                <input
                  id="timer-grace-toggle"
                  type="checkbox"
                  role="switch"
                  aria-label="Grace"
                  checked={grace}
                  onChange={(e) => setGrace(e.target.checked)}
                  className={styles.switchInput}
                />
              </label>

              <div className={styles.secondsRow}>
                <label htmlFor="timer-seconds-input" className={styles.mutedText}>
                  Seconds ({MIN_TIMER_SECONDS}–{MAX_TIMER_SECONDS})
                </label>
                <input
                  id="timer-seconds-input"
                  type="number"
                  min={MIN_TIMER_SECONDS}
                  max={MAX_TIMER_SECONDS}
                  step={1}
                  value={secondsText}
                  onChange={(e) => setSecondsText(e.target.value)}
                  className={styles.secondsInput}
                />
                {validSeconds && parsedSeconds >= 60 && (
                  <span className={styles.mutedText}>{formatDuration(parsedSeconds)}</span>
                )}
              </div>

              <div className={styles.presets}>
                {TIMER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`${styles.presetBtn} ${parsedSeconds === preset ? styles.presetBtnActive : ''}`}
                    onClick={() => setSecondsText(String(preset))}
                  >
                    {formatDuration(preset)}
                  </button>
                ))}
              </div>

              {!validSeconds && (
                <span className={styles.fieldError}>
                  Enter a whole number from {MIN_TIMER_SECONDS} to {MAX_TIMER_SECONDS}.
                </span>
              )}
            </>
          )}

          <button
            type="button"
            className={styles.primaryBtn}
            disabled={pending || !connected || !timerDirty || (enabled && !validSeconds)}
            onClick={handleApplyTimer}
          >
            <Clock size={15} aria-hidden="true" />
            <span>Apply timer</span>
          </button>
        </>
      ) : (
        <p className={styles.mutedText}>{formatTimerSummary(room.timer)}</p>
      )}
    </section>
  )
}
