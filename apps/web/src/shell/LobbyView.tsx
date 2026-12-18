import { useEffect, useState } from 'react'
import {
  AlertCircle,
  BookOpen,
  Check,
  Clock,
  Copy,
  Crown,
  History,
  Loader2,
  Lock,
  LogOut,
  Play,
  SlidersHorizontal,
  Unlock,
  WifiOff,
  X,
} from 'lucide-react'
import type { Action, RoomView } from '@thodjod/shared'
import { SpadeCrest } from './BrandMark'
import { MAX_PLAYERS, contrastInk, copyToClipboard, formatTimerSummary, initial } from './utils'
import styles from './LobbyView.module.css'

type LobbyViewProps = {
  room: RoomView
  isHost: boolean
  send: (action: Action) => void
  pending: boolean
  connected: boolean
  error: string | null
  dismiss: () => void
  onOpenHistory: () => void
  onOpenMenu: () => void
  onOpenRules: () => void
}

export function LobbyView({
  room,
  isHost,
  send,
  pending,
  connected,
  error,
  dismiss,
  onOpenHistory,
  onOpenMenu,
  onOpenRules,
}: LobbyViewProps) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1800)
    return () => window.clearTimeout(timer)
  }, [copied])

  const handleCopy = async () => {
    const ok = await copyToClipboard(room.code)
    if (ok) setCopied(true)
  }

  const hostPlayer = room.players.find((player) => player.id === room.host)
  const canStart = room.players.length >= 2 && !pending && connected

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.left}>
          <div className={styles.brand}>
            <SpadeCrest size={22} />
            <span className={styles.wordmark}>ThodJod</span>
          </div>
          <span className={styles.divider} aria-hidden="true" />
          <button
            type="button"
            className={`${styles.codeBtn} ${copied ? styles.codeCopied : ''}`}
            onClick={() => void handleCopy()}
            aria-label={`Copy room code ${room.code}`}
            title="Copy room code"
          >
            <span>{room.code}</span>
            {copied ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Copy size={13} aria-hidden="true" />
            )}
          </button>
          <span className={styles.srOnly} aria-live="polite">
            {copied ? `Room code ${room.code} copied` : ''}
          </span>
        </div>

        <div className={styles.toolbar}>
          <button
            type="button"
            className={styles.ghostBtn}
            onClick={onOpenHistory}
            aria-label="History"
          >
            <History size={15} aria-hidden="true" />
            <span className={styles.btnLabel}>History</span>
          </button>

          <button
            type="button"
            className={styles.outlineBtn}
            onClick={onOpenMenu}
            aria-label={isHost ? 'Host controls' : 'Table menu'}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span className={styles.btnLabel}>{isHost ? 'Host controls' : 'Menu'}</span>
          </button>
        </div>
      </header>

      <main className={styles.canvas}>
        {(!connected || error) && (
          <div className={styles.bannerStack}>
            {!connected && (
              <div className={styles.statusBar} role="status">
                <WifiOff size={15} aria-hidden="true" />
                <span>Connection lost — reconnecting to room {room.code}…</span>
              </div>
            )}
            {error && (
              <div className={styles.errorBar} role="alert">
                <AlertCircle size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
                <span className={styles.errorText}>{error}</span>
                <button
                  type="button"
                  className={styles.dismissBtn}
                  onClick={dismiss}
                  aria-label="Dismiss error"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}

        <div className={styles.layout}>
          <section className={styles.invite} aria-labelledby="lobby-heading">
            <span className={styles.kicker}>
              {room.locked && <Lock size={13} aria-hidden="true" />}
              <span>{room.locked ? 'Locked Table' : 'Private Table'}</span>
            </span>

            <h1 id="lobby-heading" className={styles.title}>
              {room.locked ? 'Room locked' : 'Your table'}
            </h1>
            <p className={styles.subtitle}>Share this code with your players.</p>

            <div className={styles.codeRow}>
              <span className={styles.bigCode} aria-label={`Room code ${room.code}`}>
                {room.code}
              </span>
              <button type="button" className={styles.copyPill} onClick={() => void handleCopy()}>
                {copied ? (
                  <>
                    <Check size={15} aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={15} aria-hidden="true" />
                    <span>Copy code</span>
                  </>
                )}
              </button>
            </div>

            <div className={styles.quickControls}>
              {isHost ? (
                <>
                  <button
                    type="button"
                    className={styles.pillBtn}
                    disabled={pending || !connected}
                    onClick={() => send({ type: 'lock', locked: !room.locked })}
                  >
                    {room.locked ? (
                      <>
                        <Unlock size={15} aria-hidden="true" />
                        <span>Unlock room</span>
                      </>
                    ) : (
                      <>
                        <Lock size={15} aria-hidden="true" />
                        <span>Lock room</span>
                      </>
                    )}
                  </button>

                  <button type="button" className={styles.pillBtn} onClick={onOpenMenu}>
                    <Clock size={15} aria-hidden="true" />
                    <span>{formatTimerSummary(room.timer)}</span>
                  </button>
                </>
              ) : (
                <>
                  <span className={styles.pillStatic}>
                    {room.locked ? (
                      <Lock size={14} aria-hidden="true" />
                    ) : (
                      <Unlock size={14} aria-hidden="true" />
                    )}
                    <span>{room.locked ? 'Room locked' : 'Room open'}</span>
                  </span>
                  <span className={styles.pillStatic}>
                    <Clock size={14} aria-hidden="true" />
                    <span>{formatTimerSummary(room.timer)}</span>
                  </span>
                </>
              )}
            </div>

            <div className={styles.secondaryRow}>
              <button type="button" className={styles.textAction} onClick={onOpenRules}>
                <BookOpen size={15} aria-hidden="true" />
                <span>How to play</span>
              </button>
              <button
                type="button"
                className={styles.textAction}
                disabled={pending || !connected}
                onClick={() => send({ type: 'leave' })}
              >
                <LogOut size={15} aria-hidden="true" />
                <span>Leave room</span>
              </button>
            </div>
          </section>

          <section className={styles.card} aria-labelledby="lobby-players-heading">
            <div className={styles.cardHead}>
              <h2 id="lobby-players-heading" className={styles.cardTitle}>
                Players
              </h2>
              <span className={styles.seats}>
                {room.players.length} of {MAX_PLAYERS} seats
              </span>
            </div>

            <ul className={styles.playerList}>
              {room.players.map((player) => {
                const isMe = player.id === room.me
                const isPlayerHost = player.id === room.host
                return (
                  <li key={player.id} className={styles.playerRow}>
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

                    <div className={styles.playerInfo}>
                      <span className={styles.playerName}>
                        {player.name}
                        {isMe && <span className={styles.youTag}>(You)</span>}
                      </span>
                      {!player.connected && (
                        <span className={styles.offlineSub}>
                          <WifiOff size={12} aria-hidden="true" />
                          <span>Disconnected</span>
                        </span>
                      )}
                    </div>

                    {isPlayerHost ? (
                      <span className={styles.hostTag}>
                        <Crown size={14} aria-hidden="true" />
                        <span>Host</span>
                      </span>
                    ) : isHost ? (
                      <div className={styles.rowActions}>
                        <button
                          type="button"
                          className={styles.rowBtn}
                          disabled={!player.connected || pending || !connected}
                          title={
                            player.connected
                              ? `Transfer host to ${player.name}`
                              : `${player.name} must be connected to become host`
                          }
                          onClick={() => send({ type: 'transfer', id: player.id })}
                        >
                          Make host
                        </button>
                        <button
                          type="button"
                          className={`${styles.rowBtn} ${styles.rowBtnDanger}`}
                          disabled={pending || !connected}
                          aria-label={`Kick ${player.name}`}
                          onClick={() => send({ type: 'kick', id: player.id })}
                        >
                          Kick
                        </button>
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>

            <div className={styles.cardFoot}>
              {isHost ? (
                <>
                  <button
                    type="button"
                    className={styles.startBtn}
                    disabled={!canStart}
                    aria-busy={pending}
                    onClick={() => send({ type: 'start' })}
                  >
                    {pending ? (
                      <Loader2 size={16} className={styles.spin} aria-hidden="true" />
                    ) : (
                      <Play size={16} aria-hidden="true" />
                    )}
                    <span>{pending ? 'Starting…' : 'Start game'}</span>
                  </button>
                  <p className={styles.metaFoot}>
                    {room.players.length < 2
                      ? 'Need at least 2 players to start · 12 cards each'
                      : '2–8 players · 12 cards each'}
                  </p>
                </>
              ) : (
                <>
                  <div className={styles.waitingBox}>
                    Waiting for {hostPlayer?.name ?? 'the host'} to start the game…
                  </div>
                  <p className={styles.metaFoot}>2–8 players · 12 cards each</p>
                </>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
