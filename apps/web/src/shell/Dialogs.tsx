import { useEffect, useState } from 'react'
import {
  BookOpen,
  Check,
  Clock,
  Copy,
  Crown,
  Eye,
  Flag,
  Lock,
  LogOut,
  Trophy,
  Unlock,
  UserMinus,
  WifiOff,
  X,
} from 'lucide-react'
import type { Action, RoomView, Timer } from '@thodjod/shared'
import {
  MAX_TIMER_SECONDS,
  MIN_TIMER_SECONDS,
  contrastInk,
  copyToClipboard,
  formatClockTime,
  formatDuration,
  formatRelativeTime,
  formatTimerSummary,
  initial,
  ordinal,
  sortFinalStandings,
} from './utils'
import styles from './Dialogs.module.css'

const TIMER_MODES: { value: Timer['mode']; label: string; description: string }[] = [
  { value: 'off', label: 'Off', description: 'No turn time limit.' },
  {
    value: 'display',
    label: 'Display only',
    description: 'Shows a countdown; turns continue past zero.',
  },
  {
    value: 'warning',
    label: 'Warning',
    description: 'Highlights overtime at zero; turns continue.',
  },
  {
    value: 'auto',
    label: 'Auto draw',
    description: 'At zero, restore the starting board, draw one card and pass the turn.',
  },
]

const TIMER_PRESETS = [30, 60, 120, 300]

export function HistoryDialog({ room, onClose }: { room: RoomView; onClose: () => void }) {
  const entries = [...room.history].reverse()

  return (
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={styles.drawer}
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-dialog-title"
      >
        <div className={styles.dialogHead}>
          <h2 id="history-dialog-title" className={styles.dialogTitle}>
            History
          </h2>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close history"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.body}>
          {entries.length === 0 ? (
            <p className={styles.emptyState}>No moves yet.</p>
          ) : (
            <div className={styles.section}>
              <span className={styles.sectionTitle}>Latest first</span>
              <ol className={styles.list}>
                {entries.map((entry, idx) => (
                  <li key={`${entry.at}-${entries.length - idx}`} className={styles.historyRow}>
                    <span className={styles.historyText}>{entry.text}</span>
                    <time
                      className={styles.historyTime}
                      dateTime={new Date(entry.at).toISOString()}
                      title={formatClockTime(entry.at)}
                    >
                      {formatRelativeTime(entry.at, room.now)}
                    </time>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function HowToPlayDialog({ onClose }: { onClose: () => void }) {
  return (
    <div
      className={`${styles.backdrop} ${styles.backdropCenter}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rules-dialog-title"
      >
        <div className={styles.dialogHead}>
          <h2 id="rules-dialog-title" className={styles.dialogTitle}>
            How to play
          </h2>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close how to play"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.body}>
          <div className={styles.ruleGroup}>
            <h3 className={styles.ruleHeading}>Setup</h3>
            <ul className={styles.ruleList}>
              <li>
                Deal <strong>12 cards</strong> each from three decks to <strong>2–8 players</strong>
                .
              </li>
            </ul>
          </div>

          <div className={styles.ruleGroup}>
            <h3 className={styles.ruleHeading}>Valid melds</h3>
            <ul className={styles.ruleList}>
              <li>
                A <strong>set</strong> has 3 or 4 cards of the same rank in{' '}
                <strong>distinct suits</strong>.
              </li>
              <li>
                A <strong>run</strong> has 3 or more consecutive ascending cards of the{' '}
                <strong>same suit</strong>. Ace can be low (<strong>A-2-3</strong>) or high (
                <strong>Q-K-A</strong>), with <strong>no wrap-around</strong>.
              </li>
            </ul>
          </div>

          <div className={styles.ruleGroup}>
            <h3 className={styles.ruleHeading}>On your turn</h3>
            <ul className={styles.ruleList}>
              <li>
                Drag a card to move it and everything below it. You can also click a card, then
                click an open spot or another stack. Use <strong>Undo</strong> to go back one move
                or <strong>Reset turn</strong> to restore the starting board.
              </li>
              <li>
                Your turn ends when you add <strong>one hand card</strong> to a stack, play{' '}
                <strong>three hand cards</strong> together as a new meld, or{' '}
                <strong>draw one</strong>.
              </li>
              <li>
                The <strong>entire board must be valid</strong> before a play completes your turn.
              </li>
            </ul>
          </div>

          <div className={styles.ruleGroup}>
            <h3 className={styles.ruleHeading}>Winning</h3>
            <ul className={styles.ruleList}>
              <li>
                You earn your <strong>placement</strong> (1st, 2nd, 3rd…) the moment your hand is
                empty.
              </li>
              <li>
                If the draw deck runs out, remaining players are ranked by{' '}
                <strong>fewest remaining cards</strong>.
              </li>
            </ul>
          </div>
        </div>

        <div className={styles.modalFooter}>
          <button type="button" className={styles.primaryBtn} onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </div>
  )
}

type MenuDrawerProps = {
  room: RoomView
  isHost: boolean
  send: (action: Action) => void
  pending: boolean
  connected: boolean
  onClose: () => void
  onOpenRules: () => void
}

export function MenuDrawer({
  room,
  isHost,
  send,
  pending,
  connected,
  onClose,
  onOpenRules,
}: MenuDrawerProps) {
  const [copied, setCopied] = useState(false)
  const [timerMode, setTimerMode] = useState<Timer['mode']>(room.timer.mode)
  const [secondsText, setSecondsText] = useState(String(room.timer.seconds))
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)

  useEffect(() => {
    setTimerMode(room.timer.mode)
    setSecondsText(String(room.timer.seconds))
  }, [room.timer.mode, room.timer.seconds])

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1800)
    return () => window.clearTimeout(timer)
  }, [copied])

  const isLobby = room.game === null
  const isActiveGame = room.game !== null && room.game.active !== null
  const otherPlayers = room.players.filter((player) => player.id !== room.me)
  const removablePlayers = isActiveGame
    ? otherPlayers.filter((player) => !player.connected && player.rank === null && player.count > 0)
    : []
  const confirmTarget = confirmRemoveId
    ? (removablePlayers.find((player) => player.id === confirmRemoveId) ?? null)
    : null
  const hasFinisher = room.players.some((player) => player.rank !== null)

  const parsedSeconds = Number(secondsText.trim())
  const validSeconds =
    secondsText.trim() !== '' &&
    Number.isInteger(parsedSeconds) &&
    parsedSeconds >= MIN_TIMER_SECONDS &&
    parsedSeconds <= MAX_TIMER_SECONDS

  const timerDirty =
    timerMode !== room.timer.mode || (validSeconds && parsedSeconds !== room.timer.seconds)

  const activeModeInfo = TIMER_MODES.find((item) => item.value === timerMode) ?? TIMER_MODES[0]

  const handleCopy = async () => {
    const ok = await copyToClipboard(room.code)
    if (ok) setCopied(true)
  }

  const handleApplyTimer = () => {
    if (pending || !connected) return
    const safeSeconds = validSeconds
      ? parsedSeconds
      : Math.min(MAX_TIMER_SECONDS, Math.max(MIN_TIMER_SECONDS, room.timer.seconds))
    if (timerMode !== 'off' && !validSeconds) return
    send({
      type: 'timer',
      timer: { seconds: safeSeconds, mode: timerMode },
    })
  }

  return (
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={styles.drawer}
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-drawer-title"
      >
        <div className={styles.dialogHead}>
          <h2 id="menu-drawer-title" className={styles.dialogTitle}>
            {isHost ? 'Host controls' : 'Table menu'}
          </h2>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close menu"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.body}>
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>Room</h3>
            <div className={styles.rowSpread}>
              <span className={styles.roomCode}>{room.code}</span>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => void handleCopy()}
              >
                {copied ? (
                  <Check size={15} aria-hidden="true" />
                ) : (
                  <Copy size={15} aria-hidden="true" />
                )}
                <span>{copied ? 'Copied' : 'Copy code'}</span>
              </button>
            </div>

            {isLobby && isHost && (
              <div className={styles.rowSpread}>
                <span className={styles.mutedText}>
                  {room.locked
                    ? 'New players cannot join while locked.'
                    : 'Open for players with the code.'}
                </span>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={pending || !connected}
                  onClick={() => send({ type: 'lock', locked: !room.locked })}
                >
                  {room.locked ? (
                    <>
                      <Unlock size={14} aria-hidden="true" />
                      <span>Unlock</span>
                    </>
                  ) : (
                    <>
                      <Lock size={14} aria-hidden="true" />
                      <span>Lock</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {isLobby && !isHost && (
              <p className={styles.mutedText}>
                {room.locked ? 'Room is locked by the host.' : 'Room is open for new players.'}
              </p>
            )}
          </section>

          <div className={styles.divider} />

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>Turn timer</h3>
            {isHost && (isLobby || isActiveGame) ? (
              <>
                <div className={styles.modeGroup} role="radiogroup" aria-label="Turn timer mode">
                  {TIMER_MODES.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={timerMode === option.value}
                      className={`${styles.modeBtn} ${timerMode === option.value ? styles.modeBtnActive : ''}`}
                      onClick={() => setTimerMode(option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>

                <p className={styles.mutedText}>{activeModeInfo.description}</p>

                {timerMode !== 'off' && (
                  <>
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
                  disabled={
                    pending || !connected || !timerDirty || (timerMode !== 'off' && !validSeconds)
                  }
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

          {isHost && (isLobby || isActiveGame) && otherPlayers.length > 0 && (
            <>
              <div className={styles.divider} />

              <section className={styles.section}>
                <h3 className={styles.sectionTitle}>Players</h3>
                <ul className={styles.list}>
                  {otherPlayers.map((player) => {
                    const canTransfer = player.connected && !pending && connected
                    const canRemoveMidgame =
                      isActiveGame && !player.connected && player.rank === null && player.count > 0

                    return (
                      <li key={player.id} className={styles.listItem}>
                        <span
                          className={`${styles.avatar} ${!player.connected ? styles.avatarOffline : ''}`}
                          style={{
                            backgroundColor: player.color,
                            color: contrastInk(player.color),
                          }}
                          aria-hidden="true"
                        >
                          {initial(player.name)}
                        </span>

                        <div className={styles.itemMain}>
                          <span className={styles.itemName}>{player.name}</span>
                          <span className={styles.itemSub}>
                            {!player.connected ? (
                              <>
                                <WifiOff size={11} aria-hidden="true" />
                                <span>
                                  Disconnected
                                  {isActiveGame && player.rank === null
                                    ? ` · ${player.count} ${player.count === 1 ? 'card' : 'cards'}`
                                    : ''}
                                </span>
                              </>
                            ) : player.rank !== null ? (
                              <>
                                <Crown size={11} aria-hidden="true" />
                                <span>{ordinal(player.rank)} place</span>
                              </>
                            ) : isActiveGame ? (
                              <span>
                                {player.count} {player.count === 1 ? 'card' : 'cards'}
                              </span>
                            ) : (
                              <span>Connected</span>
                            )}
                          </span>
                        </div>

                        <button
                          type="button"
                          className={styles.smallBtn}
                          disabled={!canTransfer}
                          title={
                            player.connected
                              ? `Transfer host to ${player.name}`
                              : 'Player must be connected to receive host'
                          }
                          onClick={() => send({ type: 'transfer', id: player.id })}
                        >
                          Make host
                        </button>

                        {isLobby && (
                          <button
                            type="button"
                            className={`${styles.smallBtn} ${styles.smallBtnDanger}`}
                            disabled={pending || !connected}
                            aria-label={`Kick ${player.name}`}
                            onClick={() => send({ type: 'kick', id: player.id })}
                          >
                            Kick
                          </button>
                        )}

                        {canRemoveMidgame && (
                          <button
                            type="button"
                            className={`${styles.smallBtn} ${styles.smallBtnDanger}`}
                            disabled={pending || !connected}
                            aria-label={`Remove ${player.name}`}
                            onClick={() => setConfirmRemoveId(player.id)}
                          >
                            Remove
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>

                {confirmTarget && (
                  <div
                    className={styles.confirmBox}
                    role="alertdialog"
                    aria-labelledby="confirm-remove-title"
                  >
                    <span id="confirm-remove-title" className={styles.confirmTitle}>
                      Remove {confirmTarget.name}?
                    </span>
                    <p className={styles.mutedText}>
                      {confirmTarget.name} is disconnected with {confirmTarget.count}{' '}
                      {confirmTarget.count === 1 ? 'card' : 'cards'} left. Confirming will remove
                      them from the game and shuffle their hand back into the draw pile.
                    </p>
                    <div className={styles.confirmActions}>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => setConfirmRemoveId(null)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className={styles.dangerSolidBtn}
                        disabled={pending || !connected}
                        onClick={() => {
                          send({ type: 'remove', id: confirmTarget.id })
                          setConfirmRemoveId(null)
                        }}
                      >
                        <UserMinus size={14} aria-hidden="true" />
                        <span>Confirm removal</span>
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}

          {isHost && isActiveGame && (
            <>
              <div className={styles.divider} />

              <section className={styles.section}>
                <h3 className={styles.sectionTitle}>Game</h3>
                <button
                  type="button"
                  className={`${styles.dangerBtn} ${styles.fullWidth}`}
                  disabled={!hasFinisher || pending || !connected}
                  onClick={() => {
                    send({ type: 'end' })
                    onClose()
                  }}
                >
                  <Flag size={15} aria-hidden="true" />
                  <span>End game</span>
                </button>
                <p className={styles.mutedText}>
                  {hasFinisher
                    ? 'Ends the game immediately and ranks remaining players by fewest cards.'
                    : 'Available after the first player finishes.'}
                </p>
              </section>
            </>
          )}

          <div className={styles.divider} />

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>Table</h3>
            <button
              type="button"
              className={`${styles.secondaryBtn} ${styles.fullWidth}`}
              onClick={onOpenRules}
            >
              <BookOpen size={15} aria-hidden="true" />
              <span>How to play</span>
            </button>

            <button
              type="button"
              className={`${styles.dangerBtn} ${styles.fullWidth}`}
              disabled={pending || !connected}
              onClick={() => {
                send({ type: 'leave' })
                onClose()
              }}
            >
              <LogOut size={15} aria-hidden="true" />
              <span>Leave room</span>
            </button>

            {isActiveGame && (
              <p className={styles.mutedText}>
                {isHost
                  ? 'Leaving midgame disconnects you while reserving your seat, and transfers host to a connected player.'
                  : 'To return, join with this code in the same browser. Your seat stays reserved until the host removes you.'}
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

export function PlacementToast({
  playerName,
  playerColor,
  rank,
  isMe,
  remainingCount,
  onDismiss,
}: {
  playerName: string
  playerColor: string
  rank: number
  isMe: boolean
  remainingCount: number
  onDismiss: () => void
}) {
  return (
    <div className={styles.placementWrap} role="status" aria-live="polite">
      <div className={styles.placementCard} onClick={onDismiss}>
        <span
          className={styles.placementAvatar}
          style={{ backgroundColor: playerColor, color: contrastInk(playerColor) }}
          aria-hidden="true"
        >
          {initial(playerName)}
        </span>
        <p className={styles.placementTitle}>
          {isMe ? `You finished ${ordinal(rank)}` : `${playerName} finished ${ordinal(rank)}`}
        </p>
        <span className={styles.placementSub}>
          {remainingCount > 1
            ? `${remainingCount} players still in play`
            : remainingCount === 1
              ? '1 player still in play'
              : 'All players finished'}
        </span>
      </div>
    </div>
  )
}

export function FinalRankingOverlay({
  room,
  send,
  pending,
  connected,
  peeking,
  onSetPeeking,
}: {
  room: RoomView
  send: (action: Action) => void
  pending: boolean
  connected: boolean
  peeking: boolean
  onSetPeeking: (next: boolean) => void
}) {
  if (peeking) {
    return (
      <button type="button" className={styles.peekPill} onClick={() => onSetPeeking(false)}>
        <Trophy size={16} className={styles.rankFirstIcon} aria-hidden="true" />
        <span>Show final standings</span>
      </button>
    )
  }

  const standings = sortFinalStandings(room.players)

  return (
    <div className={`${styles.backdrop} ${styles.backdropCenter} ${styles.backdropStage}`}>
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="final-ranking-title"
      >
        <div className={styles.dialogHead}>
          <h2 id="final-ranking-title" className={styles.dialogTitle}>
            Final standings
          </h2>
          <button type="button" className={styles.secondaryBtn} onClick={() => onSetPeeking(true)}>
            <Eye size={15} aria-hidden="true" />
            <span>View board</span>
          </button>
        </div>

        <div className={styles.body}>
          <ol className={styles.rankingList}>
            {standings.map((player, idx) => {
              const displayRank = player.rank ?? idx + 1
              const isFirst = displayRank === 1
              const isMe = player.id === room.me
              return (
                <li
                  key={player.id}
                  className={`${styles.rankingRow} ${isFirst ? styles.rankingRowFirst : ''}`}
                >
                  <span className={styles.rankBadge}>
                    {isFirst && (
                      <Trophy size={15} className={styles.rankFirstIcon} aria-hidden="true" />
                    )}
                    <span>{ordinal(displayRank)}</span>
                  </span>

                  <span
                    className={styles.avatar}
                    style={{
                      backgroundColor: player.color,
                      color: contrastInk(player.color),
                    }}
                    aria-hidden="true"
                  >
                    {initial(player.name)}
                  </span>

                  <div className={styles.itemMain}>
                    <span className={styles.itemName}>
                      {player.name}
                      {isMe ? ' (You)' : ''}
                    </span>
                  </div>

                  <span className={styles.rankingStatus}>
                    {player.count === 0
                      ? 'Finished'
                      : `${player.count} ${player.count === 1 ? 'card' : 'cards'} left`}
                  </span>
                </li>
              )
            })}
          </ol>
        </div>

        <div className={styles.modalFooter}>
          <button
            type="button"
            className={styles.primaryBtn}
            disabled={pending || !connected}
            onClick={() => send({ type: 'leave' })}
          >
            <LogOut size={15} aria-hidden="true" />
            <span>Leave room</span>
          </button>
        </div>
      </div>
    </div>
  )
}
