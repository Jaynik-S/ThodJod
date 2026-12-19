import type { Action, RoomView } from '@thodjod/shared'
import { AlertTriangle, Clock, RotateCcw, SkipForward, Undo2, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { contrastInk, initial } from '../shell/utils'
import { DeckCardIcon } from './CardArt'
import { canHostSkipTurn, computeTimerState, isTimerTicking } from './model'
import styles from './TurnRail.module.css'

export interface TurnRailProps {
  room: RoomView
  send: (action: Action) => void
  pending: boolean
  clockOffset: number
  canDraw: boolean
  canReset: boolean
  canUndo: boolean
  onDraw: () => void
  onReset: () => void
  onUndo: () => void
}

export function TurnRail({
  room,
  send,
  pending,
  clockOffset,
  canDraw,
  canReset,
  canUndo,
  onDraw,
  onReset,
  onUndo,
}: TurnRailProps) {
  const game = room.game
  const ticking = isTimerTicking(game, room.timer)
  const [nowMs, setNowMs] = useState<number>(() => Date.now() + clockOffset)

  useEffect(() => {
    if (!ticking) return
    setNowMs(Date.now() + clockOffset)
    const id = window.setInterval(() => {
      setNowMs(Date.now() + clockOffset)
    }, 250)
    return () => window.clearInterval(id)
  }, [ticking, clockOffset, game?.turn, game?.deadline, game?.skipAt, room.timer.mode])

  if (!game) return null

  const isGameOver = game.active === null
  const isMyTurn = game.active === room.me
  const activePlayer =
    game.active !== null ? (room.players.find((p) => p.id === game.active) ?? null) : null

  const turnHeading = isGameOver
    ? 'Game over'
    : isMyTurn
      ? 'Your turn'
      : `${activePlayer?.name ?? 'Player'}’s turn`

  const timerState = computeTimerState(game, room.timer, nowMs)
  const showHostSkip = room.me === room.host && timerState.hostSkipReady
  const hostSkipEnabled = canHostSkipTurn(room, timerState, pending)
  const hasTimerCluster = Boolean(timerState.label || showHostSkip || timerState.skipLabel)

  const drawOvertime = canDraw && timerState.isOvertime
  const drawLowPulse = canDraw && timerState.isLowTime

  const handleSkip = () => {
    if (!hostSkipEnabled) return
    send({ type: 'skip' })
  }

  return (
    <div
      className={[
        styles.rail,
        isMyTurn ? styles.railOwnTurn : '',
        timerState.strongWarning ? styles.railOvertime : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Left: Prominent single-target Draw 1 button */}
      <div className={styles.drawZone}>
        <button
          type="button"
          className={[
            styles.drawBtn,
            canDraw ? styles.drawBtnReady : '',
            drawOvertime ? styles.drawBtnOvertime : drawLowPulse ? styles.drawBtnLow : '',
          ]
            .filter(Boolean)
            .join(' ')}
          onClick={onDraw}
          disabled={!canDraw}
          aria-label={`Draw 1 (${game.pileCount} left)`}
          title={canDraw ? `Draw 1 card (${game.pileCount} left)` : undefined}
        >
          <span className={styles.drawArt} aria-hidden="true">
            <DeckCardIcon empty={game.pileCount === 0} />
          </span>
          <span className={styles.drawCopy} aria-hidden="true">
            <span className={styles.drawLabel}>Draw 1</span>
            <span className={styles.drawCount}>{game.pileCount} left</span>
          </span>
        </button>
      </div>

      {/* Center: Turn plaque, timer, host skip & offline skip */}
      <div className={styles.turnCenter}>
        <span className={styles.turnRule} aria-hidden="true" />

        <div
          className={[
            styles.turnPlaque,
            isMyTurn
              ? styles.turnPlaqueOwn
              : isGameOver
                ? styles.turnPlaqueOver
                : styles.turnPlaqueOther,
            timerState.strongWarning ? styles.turnPlaqueOvertime : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <div className={styles.turnIdentity}>
            {isMyTurn ? (
              <span className={styles.ownDot} aria-hidden="true" />
            ) : activePlayer ? (
              <span
                className={styles.turnAvatar}
                style={{
                  backgroundColor: activePlayer.color,
                  color: contrastInk(activePlayer.color),
                }}
                aria-hidden="true"
              >
                {initial(activePlayer.name)}
              </span>
            ) : null}
            <h2 className={styles.turnTitle}>{turnHeading}</h2>
          </div>

          {hasTimerCluster && (
            <div className={styles.timerGroup}>
              {timerState.label && (
                <span
                  className={[
                    styles.timerPill,
                    timerState.isOvertime
                      ? styles.timerPillOvertime
                      : timerState.isLowTime
                        ? styles.timerPillLow
                        : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  role="timer"
                  aria-live="off"
                >
                  {timerState.isOvertime ? (
                    <AlertTriangle size={13} strokeWidth={2.3} aria-hidden="true" />
                  ) : (
                    <Clock size={13} strokeWidth={2.2} aria-hidden="true" />
                  )}
                  <span>{timerState.label}</span>
                </span>
              )}

              {showHostSkip && (
                <button
                  type="button"
                  className={styles.skipBtn}
                  onClick={handleSkip}
                  disabled={!hostSkipEnabled}
                >
                  <SkipForward size={13} strokeWidth={2.3} aria-hidden="true" />
                  <span>Skip turn</span>
                </button>
              )}

              {timerState.skipLabel && (
                <span className={`${styles.timerPill} ${styles.timerPillSkip}`} role="status">
                  <WifiOff size={12} strokeWidth={2.2} aria-hidden="true" />
                  <span>{timerState.skipLabel}</span>
                </span>
              )}
            </div>
          )}

          <span className={styles.srOnly} role="status" aria-live="polite">
            {timerState.strongWarning
              ? showHostSkip
                ? 'Turn time expired. Host can skip turn.'
                : 'Turn time expired.'
              : ''}
          </span>
        </div>

        <span className={`${styles.turnRule} ${styles.turnRuleRight}`} aria-hidden="true" />
      </div>

      {/* Right: Undo & Reset turn */}
      <div className={styles.railTools}>
        <button type="button" className={styles.undoBtn} onClick={onUndo} disabled={!canUndo}>
          <Undo2 size={15} strokeWidth={2} aria-hidden="true" />
          <span>Undo</span>
        </button>
        <button type="button" className={styles.resetBtn} onClick={onReset} disabled={!canReset}>
          <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
          <span>Reset turn</span>
        </button>
      </div>
    </div>
  )
}
