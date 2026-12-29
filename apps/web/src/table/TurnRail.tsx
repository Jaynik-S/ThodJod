import { PlayerAvatar } from '../shell/PlayerAvatar'
import { TIME_EXTENSIONS, type Action, type RoomView } from '@thodjod/shared'
import {
  AlertTriangle,
  Clock,
  TimerReset,
  RotateCcw,
  SkipForward,
  Undo2,
  WifiOff,
} from 'lucide-react'
import { useEffect, useState } from 'react'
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

  const turnHeading = isGameOver ? 'Game over' : `${activePlayer?.name ?? 'Player'}’s turn`

  const timerState = computeTimerState(game, room.timer, nowMs)
  const urgent = timerState.isOvertime || (timerState.isLowTime && timerState.remainingMs < 5000)
  const showHostSkip = room.me === room.host && timerState.hostSkipReady
  const hostSkipEnabled = canHostSkipTurn(room, timerState, pending)
  const hasTimerCluster = Boolean(timerState.label || showHostSkip || timerState.skipLabel)

  const extensions = game.extensionsLeft ?? 0
  const showExtension = isMyTurn && room.timer.mode !== 'off' && game.deadline !== null
  const drawLabel = `Draw 1 (${game.pileCount} left)`
  const drawHint = game.valid ? drawLabel : `${drawLabel} and restore the starting board`
  const drawOvertime = canDraw && timerState.isOvertime
  const drawLowPulse = canDraw && timerState.isLowTime

  const handleSkip = () => {
    if (!hostSkipEnabled) return
    send({ type: 'skip' })
  }

  const timerGroup = hasTimerCluster ? (
    <div className={styles.timerGroup}>
      {timerState.label && (
        <span
          className={[
            styles.timerPill,
            urgent ? styles.timerUrgent : timerState.isLowTime ? styles.timerPillLow : '',
            timerState.isOvertime ? styles.timerPillOvertime : '',
          ]
            .filter(Boolean)
            .join(' ')}
          role="timer"
          aria-live="off"
        >
          {urgent ? (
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
  ) : null

  const timerAnnouncement = (
    <span className={styles.srOnly} role="status" aria-live="polite">
      {timerState.strongWarning
        ? showHostSkip
          ? 'Turn time expired. Host can skip turn.'
          : 'Turn time expired.'
        : urgent
          ? 'Less than five seconds left.'
          : ''}
    </span>
  )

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
          aria-label={canDraw ? drawHint : drawLabel}
          title={canDraw ? drawHint : undefined}
        >
          <span className={styles.drawArt} aria-hidden="true">
            <DeckCardIcon empty={game.pileCount === 0} />
          </span>
          <span className={styles.drawCopy} aria-hidden="true">
            <span className={styles.drawLabel}>Draw 1</span>
            <span className={styles.drawCount}>{game.pileCount} left</span>
          </span>
        </button>
        {showExtension && (
          <div className={styles.extensionZone}>
            <button
              type="button"
              className={styles.extension}
              disabled={
                pending || extensions === 0 || (room.timer.mode === 'auto' && timerState.isOvertime)
              }
              aria-label={`Reset timer (${extensions} of ${TIME_EXTENSIONS} left)`}
              title={`Reset to ${room.timer.seconds}s · ${extensions} left this game`}
              onClick={() => send({ type: 'extend' })}
            >
              <TimerReset size={18} aria-hidden="true" />
              <span className={styles.extensionLabel}>Reset timer</span>
              <b>
                {extensions}/{TIME_EXTENSIONS}
              </b>
            </button>
          </div>
        )}
      </div>

      {/* Center: Own turn keeps only functional timer/overtime/skip controls;
          other turns & game over keep the full turn plaque. */}
      {isMyTurn ? (
        <div
          className={[
            styles.turnCenter,
            styles.turnCenterOwn,
            !hasTimerCluster ? styles.turnCenterSrOnly : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {timerGroup}
          {timerAnnouncement}
        </div>
      ) : (
        <div className={styles.turnCenter}>
          <span className={styles.turnRule} aria-hidden="true" />

          <div
            className={[
              styles.turnPlaque,
              isGameOver ? styles.turnPlaqueOver : styles.turnPlaqueOther,
              timerState.strongWarning ? styles.turnPlaqueOvertime : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <div className={styles.turnIdentity}>
              {activePlayer ? (
                <PlayerAvatar className={styles.turnAvatar} player={activePlayer} />
              ) : null}
              <h2 className={styles.turnTitle}>{turnHeading}</h2>
            </div>

            {timerGroup}
            {timerAnnouncement}
          </div>

          <span className={`${styles.turnRule} ${styles.turnRuleRight}`} aria-hidden="true" />
        </div>
      )}

      {/* Right: Undo & Reset turn */}
      <div className={styles.railTools}>
        <button
          type="button"
          aria-label="Undo"
          className={styles.undoBtn}
          onClick={onUndo}
          disabled={!canUndo}
        >
          <Undo2 size={15} strokeWidth={2} aria-hidden="true" />
          <span>Undo</span>
        </button>
        <button
          type="button"
          aria-label="Reset turn"
          className={styles.resetBtn}
          onClick={onReset}
          disabled={!canReset}
        >
          <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
          <span>Reset turn</span>
        </button>
      </div>
    </div>
  )
}
