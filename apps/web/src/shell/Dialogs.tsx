import { PlayerAvatar } from './PlayerAvatar'
import { useEffect, useState } from 'react'
import {
  BookOpen,
  Check,
  Copy,
  Crown,
  Flag,
  Lock,
  LogOut,
  Unlock,
  UserMinus,
  WifiOff,
  X,
} from 'lucide-react'
import {
  DEFAULT_HAND_SIZE,
  MIN_HAND_SIZE,
  TIME_EXTENSIONS,
  TOTAL_CARDS,
  maxHandSize,
  type Action,
  type RoomView,
} from '@thodjod/shared'
import { copyToClipboard, ordinal } from './utils'
import { APP_VERSION } from './version'
import styles from './Dialogs.module.css'

import { TimerSettings } from './TimerSettings'

export function HowToPlayDialog({ onClose }: { onClose: () => void }) {
  return (
    <div
      className={`${styles.backdrop} ${styles.backdropCenter}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={`${styles.modal} ${styles.rulesModal}`}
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

        <div className={`${styles.body} ${styles.rulesBody}`}>
          <div className={styles.goalBox}>
            <p className={styles.goalText}>
              Empty your hand first by building and rearranging valid sets on the table.
            </p>
            <div className={styles.factsRow}>
              <span className={styles.factPill}>2–8 players</span>
              <span className={styles.factPill}>3 decks ({TOTAL_CARDS} cards)</span>
              <span className={styles.factPill}>
                {DEFAULT_HAND_SIZE} cards each · host picks {MIN_HAND_SIZE}–{maxHandSize(2)}
              </span>
            </div>
          </div>

          <section className={styles.ruleSection}>
            <h3 className={styles.ruleSectionTitle}>Valid sets</h3>
            <div className={styles.setsGrid}>
              <div className={styles.setCard}>
                <div className={styles.setHead}>
                  <span className={styles.setName}>Same-rank set</span>
                  <span className={styles.setBadge}>3–4 cards</span>
                </div>
                <div className={styles.chipsRow}>
                  <span className={styles.ruleCardChip}>7♠</span>
                  <span className={`${styles.ruleCardChip} ${styles.ruleCardChipRed}`}>7♥</span>
                  <span className={styles.ruleCardChip}>7♣</span>
                  <span className={styles.chipSep}>or +</span>
                  <span className={`${styles.ruleCardChip} ${styles.ruleCardChipRed}`}>7♦</span>
                </div>
                <p className={styles.setDesc}>
                  Matching rank, <strong>all different suits</strong>.
                </p>
              </div>

              <div className={styles.setCard}>
                <div className={styles.setHead}>
                  <span className={styles.setName}>Same-suit run</span>
                  <span className={styles.setBadge}>3+ cards</span>
                </div>
                <div className={styles.chipsRow}>
                  <span className={styles.ruleCardChip}>A♠</span>
                  <span className={styles.ruleCardChip}>2♠</span>
                  <span className={styles.ruleCardChip}>3♠</span>
                  <span className={styles.chipSep}>or</span>
                  <span className={`${styles.ruleCardChip} ${styles.ruleCardChipRed}`}>Q♥</span>
                  <span className={`${styles.ruleCardChip} ${styles.ruleCardChipRed}`}>K♥</span>
                  <span className={`${styles.ruleCardChip} ${styles.ruleCardChipRed}`}>A♥</span>
                </div>
                <p className={styles.setDesc}>
                  Consecutive, same suit. Ace is low or high — no{' '}
                  <span className={styles.noWrapTag}>K♦ A♦ 2♦</span>.
                </p>
              </div>
            </div>
          </section>

          <section className={styles.ruleSection}>
            <h3 className={styles.ruleSectionTitle}>On your turn</h3>
            <p className={styles.turnLead}>
              Rearrange table stacks freely, then end your turn one of 3 ways:
            </p>
            <div className={styles.turnGrid}>
              <div className={styles.turnTile}>
                <div className={styles.turnNum}>
                  <span className={styles.turnDot}>1</span>
                  <span>Add 1 card</span>
                </div>
                <p className={styles.turnCopy}>Add a card from your hand to any stack.</p>
              </div>
              <div className={styles.turnTile}>
                <div className={styles.turnNum}>
                  <span className={styles.turnDot}>2</span>
                  <span>Play a new set</span>
                </div>
                <p className={styles.turnCopy}>Play 3 hand cards as a new set or run.</p>
              </div>
              <div className={styles.turnTile}>
                <div className={styles.turnNum}>
                  <span className={styles.turnDot}>3</span>
                  <span>Draw 1 card</span>
                </div>
                <p className={styles.turnCopy}>Draw from the pile to end your turn.</p>
              </div>
            </div>
            <p className={styles.validityNote}>
              <strong>Valid board rule:</strong> Every stack must be valid to play. Drawing keeps
              valid edits or resets.
            </p>
          </section>

          <div className={styles.divider} />

          <section className={styles.ruleSection}>
            <h3 className={styles.ruleSectionTitle}>Controls &amp; tools</h3>
            <dl className={styles.tipsList}>
              <div className={styles.tipRow}>
                <dt className={styles.tipLabel}>Move stacks</dt>
                <dd className={styles.tipBody}>
                  Drag a card to move it with cards below, or click then place.
                </dd>
              </div>
              <div className={styles.tipRow}>
                <dt className={styles.tipLabel}>Multi-select</dt>
                <dd className={styles.tipBody}>
                  <strong>Shift+drag</strong> (desktop) to move multiple stacks together.
                </dd>
              </div>
              <div className={styles.tipRow}>
                <dt className={styles.tipLabel}>Undo &amp; Reset</dt>
                <dd className={styles.tipBody}>
                  <strong>Undo</strong> steps back one move. <strong>Reset turn</strong> restores
                  the starting board.
                </dd>
              </div>
              <div className={styles.tipRow}>
                <dt className={styles.tipLabel}>Hand sort</dt>
                <dd className={styles.tipBody}>
                  Sort by <strong>Rank</strong> or <strong>Suit</strong>, or drag cards to arrange
                  manually.
                </dd>
              </div>
              <div className={styles.tipRow}>
                <dt className={styles.tipLabel}>History</dt>
                <dd className={styles.tipBody}>
                  <strong>Locate</strong> plays, <strong>Replay</strong> turns, and see your own
                  drawn cards privately.
                </dd>
              </div>
            </dl>
          </section>

          <div className={styles.divider} />

          <section className={styles.ruleSection}>
            <h3 className={styles.ruleSectionTitle}>Timers, winning &amp; review</h3>
            <dl className={styles.tipsList}>
              <div className={styles.tipRow}>
                <dt className={styles.tipLabel}>Turn timer</dt>
                <dd className={styles.tipBody}>
                  <strong>{TIME_EXTENSIONS} resets</strong> per game. At zero,{' '}
                  <strong>Grace</strong> waits for a host skip; else auto-draw.
                </dd>
              </div>
              <div className={styles.tipRow}>
                <dt className={styles.tipLabel}>Disconnects</dt>
                <dd className={styles.tipBody}>
                  Offline for <strong>60s</strong> on your turn auto-draws while others are online.
                </dd>
              </div>
              <div className={styles.tipRow}>
                <dt className={styles.tipLabel}>Winning</dt>
                <dd className={styles.tipBody}>
                  Empty your hand to place (<strong>1st, 2nd, 3rd…</strong>), then spectate
                  remaining hands.
                </dd>
              </div>
              <div className={styles.tipRow}>
                <dt className={styles.tipLabel}>Miss Review</dt>
                <dd className={styles.tipBody}>
                  Review missed plays once you finish, or at game over for everyone.
                </dd>
              </div>
              <div className={styles.tipRow}>
                <dt className={styles.tipLabel}>Game end</dt>
                <dd className={styles.tipBody}>
                  Empty pile or host early end ranks remaining players by{' '}
                  <strong>fewest cards</strong>.
                </dd>
              </div>
            </dl>
          </section>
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
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)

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

  const handleCopy = async () => {
    const ok = await copyToClipboard(room.code)
    if (ok) setCopied(true)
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

          <TimerSettings room={room} send={send} pending={pending} connected={connected} />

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
                        <PlayerAvatar
                          className={`${styles.avatar} ${!player.connected ? styles.avatarOffline : ''}`}
                          player={player}
                        />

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

          {!isLobby && (
            <p className={styles.drawerVersion} aria-label={`Version ${APP_VERSION}`}>
              {APP_VERSION}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

export function PlacementToast({
  player,
  rank,
  isMe,
  remainingCount,
  onDismiss,
}: {
  player: RoomView['players'][number]
  rank: number
  isMe: boolean
  remainingCount: number
  onDismiss: () => void
}) {
  return (
    <div className={styles.placementWrap} role="status" aria-live="polite">
      <div className={styles.placementCard} onClick={onDismiss}>
        <PlayerAvatar className={styles.placementAvatar} player={player} />
        <p className={styles.placementTitle}>
          {isMe ? `You finished ${ordinal(rank)}` : `${player.name} finished ${ordinal(rank)}`}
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
