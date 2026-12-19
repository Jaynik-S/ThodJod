import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Crown, History, SlidersHorizontal, WifiOff } from 'lucide-react'
import type { RoomView } from '@thodjod/shared'
import { MiniCardsIcon, SpadeCrest } from './BrandMark'
import { contrastInk, copyToClipboard, initial, ordinal } from './utils'
import styles from './GameHeader.module.css'

type GameHeaderProps = {
  room: RoomView
  isHost: boolean
  onOpenHistory: () => void
  onOpenMenu: () => void
}

export function GameHeader({ room, isHost, onOpenHistory, onOpenMenu }: GameHeaderProps) {
  const [copied, setCopied] = useState(false)
  const activeItemRef = useRef<HTMLLIElement | null>(null)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1800)
    return () => window.clearTimeout(timer)
  }, [copied])

  const me = room.players.find((player) => player.id === room.me) ?? null
  const opponents = room.players.filter((player) => player.id !== room.me)
  const activeId = room.game?.active ?? null
  const isMyTurn = activeId !== null && activeId === room.me
  const hasActiveTurn = activeId !== null
  const compact = opponents.length + (isMyTurn ? 1 : 0) >= 5

  useEffect(() => {
    const el = activeItemRef.current
    if (!el || typeof el.scrollIntoView !== 'function') return
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      inline: 'nearest',
      block: 'nearest',
    })
  }, [activeId])

  const handleCopy = async () => {
    const ok = await copyToClipboard(room.code)
    if (ok) setCopied(true)
  }

  return (
    <header className={`${styles.header} ${isMyTurn ? styles.headerOwnTurn : ''}`}>
      <div className={styles.left}>
        <div className={styles.brand}>
          <SpadeCrest size={30} />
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
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
        </button>
        <span className={styles.srOnly} aria-live="polite">
          {copied ? `Room code ${room.code} copied` : ''}
        </span>
      </div>

      <div className={styles.opponentsWrap} aria-label="Players">
        <ul className={`${styles.opponents} ${compact ? styles.opponentsCompact : ''}`}>
          {isMyTurn && me && (
            <li
              ref={activeItemRef}
              className={`${styles.opponent} ${styles.opponentOwnActive}`}
              aria-current="step"
              aria-label={`${me.name}, your turn, ${me.count} ${me.count === 1 ? 'card' : 'cards'}`}
              title={`${me.name} · Your turn · ${me.count} ${me.count === 1 ? 'card' : 'cards'}`}
            >
              <span
                className={styles.avatar}
                style={{
                  backgroundColor: me.color,
                  color: contrastInk(me.color),
                }}
                aria-hidden="true"
              >
                {initial(me.name)}
              </span>

              <div className={styles.meta}>
                <div className={styles.nameRow}>
                  <span className={styles.name}>{me.name}</span>
                  <span className={`${styles.turnBadge} ${styles.turnBadgeOwn}`} aria-hidden="true">
                    Your turn
                  </span>
                </div>
                <span className={styles.sub}>
                  <MiniCardsIcon size={compact ? 11 : 12} />
                  <span>
                    {compact ? me.count : `${me.count} ${me.count === 1 ? 'card' : 'cards'}`}
                  </span>
                </span>
              </div>
            </li>
          )}

          {opponents.map((player) => {
            const isActive = activeId === player.id
            const isOffline = !player.connected
            const isRanked = player.rank !== null
            const cardWord = player.count === 1 ? 'card' : 'cards'

            const statusParts: string[] = [player.name]
            if (isActive) statusParts.push('active turn')
            if (isRanked && player.rank !== null) statusParts.push(`${ordinal(player.rank)} place`)
            else statusParts.push(`${player.count} ${cardWord}`)
            if (isOffline) statusParts.push('disconnected')

            return (
              <li
                key={player.id}
                ref={isActive ? activeItemRef : undefined}
                className={[
                  styles.opponent,
                  isActive ? styles.opponentActive : hasActiveTurn ? styles.opponentWaiting : '',
                  isOffline ? styles.opponentOffline : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-current={isActive ? 'step' : undefined}
                aria-label={statusParts.join(', ')}
                title={statusParts.join(' · ')}
              >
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

                <div className={styles.meta}>
                  <div className={styles.nameRow}>
                    <span className={styles.name}>{player.name}</span>
                    {isActive && (
                      <span className={styles.turnBadge} aria-hidden="true">
                        Turn
                      </span>
                    )}
                  </div>

                  {isOffline ? (
                    <span className={`${styles.sub} ${styles.subOffline}`}>
                      <WifiOff size={12} aria-hidden="true" />
                      <span>
                        {isRanked && player.rank !== null
                          ? `Offline · ${ordinal(player.rank)}`
                          : compact
                            ? `Off · ${player.count}`
                            : `Offline · ${player.count}`}
                      </span>
                    </span>
                  ) : isRanked && player.rank !== null ? (
                    <span className={`${styles.sub} ${styles.subRank}`}>
                      <Crown size={12} className={styles.rankIcon} aria-hidden="true" />
                      <span>
                        {compact ? ordinal(player.rank) : `${ordinal(player.rank)} place`}
                      </span>
                    </span>
                  ) : (
                    <span className={styles.sub}>
                      <MiniCardsIcon size={compact ? 11 : 12} />
                      <span>{compact ? player.count : `${player.count} ${cardWord}`}</span>
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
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
  )
}
