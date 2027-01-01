import type { CSSProperties } from 'react'
import { BookOpen, History, SlidersHorizontal, WifiOff } from 'lucide-react'
import type { RoomView } from '@thodjod/shared'
import { FaultLineMark, MiniCardsIcon } from './BrandMark'
import { FullscreenButton } from './FullscreenButton'
import { SoundToggle } from './SoundToggle'
import { GameRuntime, PlayerTime } from './GameRuntime'
import { PlayerAvatar } from './PlayerAvatar'
import { ThemePicker } from './ThemePicker'
import { HandDisplayPicker } from './HandDisplayPicker'
import type { HandDisplay } from '../table/handDisplays'
import { ordinal } from './utils'
import styles from './GameHeader.module.css'

type GameHeaderProps = {
  handDisplay: HandDisplay
  onHandDisplay: (display: HandDisplay) => void
  recommendFullscreen: boolean
  onReview?: () => void
  room: RoomView
  clockOffset: number
  isHost: boolean
  onOpenHistory: () => void
  onOpenMenu: () => void
}

function PlayerSeats({ room, clockOffset }: { room: RoomView; clockOffset: number }) {
  return (
    <ul
      className={styles.seats}
      aria-label="Players"
      style={{ '--others': room.players.length - 1 } as CSSProperties}
    >
      {room.players.map((player) => {
        const active = room.game?.active === player.id
        const local = player.id === room.me
        const place = player.rank !== null ? ordinal(player.rank) : null
        const status = [
          player.name,
          local && 'you',
          active && (local ? 'your turn' : 'active turn'),
          place ? place + ' place' : player.count + (player.count === 1 ? ' card' : ' cards'),
          !player.connected && 'disconnected',
        ].filter(Boolean)
        return (
          <li
            key={player.id}
            data-player-id={player.id}
            className={[
              styles.seat,
              active ? styles.active : styles.waiting,
              place && styles.finished,
              local && styles.local,
            ]
              .filter(Boolean)
              .join(' ')}
            aria-current={active ? 'step' : undefined}
            aria-label={status.join(', ')}
            title={status.join(' · ')}
          >
            <div className={styles.portrait}>
              <PlayerAvatar className={styles.avatar} player={player} />
              {place ? (
                <span className={styles.place}>{place}</span>
              ) : (
                !player.connected && (
                  <WifiOff className={styles.offline} size={14} aria-hidden="true" />
                )
              )}
            </div>
            <div className={styles.meta}>
              <span className={styles.nameRow}>
                <bdi className={styles.name}>{player.name}</bdi>
                {local ? <strong>You</strong> : active && <strong>Turn</strong>}
              </span>
              <span className={styles.detail}>
                <PlayerTime
                  player={player}
                  turnStart={active ? room.game?.turnStartedAt : undefined}
                  clockOffset={clockOffset}
                />
                {place && player.count === 0 ? (
                  'Finished'
                ) : (
                  <span className={styles.cardCount}>
                    <MiniCardsIcon size={12} />
                    {player.count}
                  </span>
                )}
              </span>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function GameHeader({
  handDisplay,
  onHandDisplay,
  recommendFullscreen,
  room,
  clockOffset,
  isHost,
  onOpenHistory,
  onOpenMenu,
  onReview,
}: GameHeaderProps) {
  const active = room.players.find((player) => player.id === room.game?.active)
  return (
    <header
      className={`${styles.header} ${room.game?.active === room.me ? styles.headerOwnTurn : ''}`}
    >
      <div className={styles.brand}>
        <FaultLineMark size={28} variant="dark" />
        <span className={styles.wordmark}>ThodJod</span>
        <GameRuntime room={room} clockOffset={clockOffset} />
      </div>
      <PlayerSeats room={room} clockOffset={clockOffset} />
      {active && room.players.length >= 6 && (
        <bdi aria-hidden="true" className={styles.narrowName}>
          {active.name}
        </bdi>
      )}
      <div className={styles.toolbar}>
        {onReview && (
          <button
            type="button"
            className={styles.outlineBtn}
            onClick={onReview}
            aria-label="Miss Review"
            title="Miss Review"
          >
            <BookOpen size={16} />
            <span>Miss Review</span>
          </button>
        )}
        <button type="button" onClick={onOpenHistory} aria-label="History" title="History">
          <History size={16} aria-hidden="true" />
          <span>History</span>
        </button>
        <HandDisplayPicker value={handDisplay} onChange={onHandDisplay} />
        <ThemePicker />
        <FullscreenButton recommend={recommendFullscreen} />
        <SoundToggle />
        <button
          type="button"
          className={styles.outlineBtn}
          onClick={onOpenMenu}
          aria-label={isHost ? 'Host controls' : 'Table menu'}
          title={isHost ? 'Host controls' : 'Table menu'}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
          <span>{isHost ? 'Host controls' : 'Menu'}</span>
        </button>
      </div>
    </header>
  )
}
