import { suit, type RoomView } from '@thodjod/shared'
import { Eye, Trophy, WifiOff } from 'lucide-react'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react'
import { PlayerAvatar } from '../shell/PlayerAvatar'
import { ordinal } from '../shell/utils'
import { HandCardFaceArt } from './CardArt'
import { cardAriaLabel, computeHandLayout, sortHandBySuit, suitInfo } from './model'
import styles from './SpectatorHands.module.css'

export interface SpectatorHandsProps {
  room: RoomView
  message?: string
}

export function resolveSpectatorSelection(
  spectatedIds: readonly string[],
  activeId: string | null,
  manualId: string | null,
): string | null {
  if (spectatedIds.length === 0) return null
  if (manualId && spectatedIds.includes(manualId)) return manualId
  if (activeId && spectatedIds.includes(activeId)) return activeId
  return spectatedIds[0] ?? null
}

export function nextManualSelection(clickedId: string, activeId: string | null): string | null {
  return clickedId === activeId ? null : clickedId
}

export function SpectatorHands({ room, message }: SpectatorHandsProps) {
  const game = room.game
  const spectatorHands = game?.spectatorHands

  const spectatedPlayers = useMemo(() => {
    if (!spectatorHands) return []
    return room.players.filter((player) => {
      const cards = spectatorHands[player.id]
      return Array.isArray(cards) && cards.length > 0
    })
  }, [room.players, spectatorHands])

  const spectatedIds = useMemo(
    () => spectatedPlayers.map((player) => player.id),
    [spectatedPlayers],
  )

  const [manualId, setManualId] = useState<string | null>(null)
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 1200,
    height: 118,
  })
  const stageRef = useRef<HTMLDivElement | null>(null)
  const tabRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const baseId = useId()

  // Drop stale manual selection if that player finished or was removed.
  useEffect(() => {
    if (manualId !== null && !spectatedIds.includes(manualId)) {
      setManualId(null)
    }
  }, [manualId, spectatedIds])

  useEffect(() => {
    const el = stageRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setStageSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        })
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const selectedId = resolveSpectatorSelection(spectatedIds, game?.active ?? null, manualId)

  useEffect(() => {
    if (!selectedId) return
    tabRefs.current.get(selectedId)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (stageRef.current) stageRef.current.scrollLeft = 0
  }, [selectedId])

  const selectedPlayer = spectatedPlayers.find((player) => player.id === selectedId) ?? null
  const rawCards = selectedId && spectatorHands ? spectatorHands[selectedId] : undefined
  const cards = useMemo(() => (rawCards ? sortHandBySuit(rawCards) : []), [rawCards])

  const layout = useMemo(
    () => computeHandLayout(cards.length, stageSize.width, stageSize.height),
    [cards.length, stageSize.width, stageSize.height],
  )

  if (!game || !selectedPlayer || spectatedPlayers.length === 0) return null

  const mePlayer = room.players.find((player) => player.id === room.me)
  const finishedLabel =
    mePlayer?.rank !== null && mePlayer?.rank !== undefined
      ? `You finished ${ordinal(mePlayer.rank)}`
      : 'Spectating'

  const handWidth = layout.step * Math.max(0, cards.length - 1) + layout.cardWidth
  const handScrolls = cards.length > 0 && handWidth > stageSize.width + 1

  const selectPlayer = (playerId: string) => {
    setManualId(nextManualSelection(playerId, game.active))
  }

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (spectatedPlayers.length <= 1) return
    let nextIndex: number | null = null
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % spectatedPlayers.length
    else if (e.key === 'ArrowLeft')
      nextIndex = (index - 1 + spectatedPlayers.length) % spectatedPlayers.length
    else if (e.key === 'Home') nextIndex = 0
    else if (e.key === 'End') nextIndex = spectatedPlayers.length - 1

    if (nextIndex === null) return
    e.preventDefault()
    const target = spectatedPlayers[nextIndex]!
    selectPlayer(target.id)
    tabRefs.current.get(target.id)?.focus()
  }

  const tabId = (playerId: string) => `${baseId}-tab-${playerId}`
  const panelId = `${baseId}-panel`

  return (
    <section className={styles.rail} aria-label="Spectating remaining players' hands">
      {message && (
        <span className={styles.locateNotice} role="status">
          {message}
        </span>
      )}

      <div className={styles.header}>
        <div className={styles.finishedStatus}>
          <Trophy size={15} strokeWidth={2.1} className={styles.finishedIcon} aria-hidden="true" />
          <span className={styles.finishedText}>{finishedLabel}</span>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Remaining players">
          {spectatedPlayers.map((player, index) => {
            const isSelected = player.id === selectedPlayer.id
            const isActiveTurn = player.id === game.active
            const count = spectatorHands?.[player.id]?.length ?? player.count
            const labelParts = [
              player.name,
              `${count} ${count === 1 ? 'card' : 'cards'}`,
              isActiveTurn && 'active turn',
              !player.connected && 'disconnected',
            ].filter(Boolean)

            return (
              <button
                key={player.id}
                ref={(el) => {
                  if (el) tabRefs.current.set(player.id, el)
                  else tabRefs.current.delete(player.id)
                }}
                id={tabId(player.id)}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={panelId}
                aria-label={labelParts.join(', ')}
                tabIndex={isSelected ? 0 : -1}
                data-player-id={player.id}
                data-selected={isSelected || undefined}
                data-active-turn={isActiveTurn || undefined}
                className={[
                  styles.tab,
                  isActiveTurn ? styles.tabActiveTurn : '',
                  isSelected ? styles.tabSelected : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={{ '--tab-color': player.color } as CSSProperties}
                onClick={() => selectPlayer(player.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
              >
                <span className={styles.tabAvatar} aria-hidden="true">
                  <PlayerAvatar player={player} />
                  {!player.connected && <WifiOff className={styles.tabOffline} size={10} />}
                </span>
                <bdi className={styles.tabName}>{player.name}</bdi>
                <span className={styles.tabCount} aria-hidden="true">
                  {count}
                </span>
                {isActiveTurn && (
                  <span className={styles.turnBadge} aria-hidden="true">
                    Turn
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className={styles.viewing} aria-live="polite">
          <Eye size={15} strokeWidth={2} className={styles.viewingIcon} aria-hidden="true" />
          <span className={styles.viewingText}>
            <bdi>{selectedPlayer.name}</bdi>’s hand
          </span>
        </div>
      </div>

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={tabId(selectedPlayer.id)}
        className={`${styles.stage} ${handScrolls ? styles.stageScrollable : ''}`}
        ref={stageRef}
      >
        <div role="list" aria-label={`${selectedPlayer.name}’s hand`}>
          {cards.map((cardId, idx) => {
            const s = suitInfo(suit(cardId))
            const left = layout.startX + idx * layout.step
            return (
              <div
                key={cardId}
                role="listitem"
                data-card={cardId}
                aria-label={cardAriaLabel(cardId)}
                className={`${styles.card} ${s.isRed ? styles.red : ''}`}
                style={{
                  width: layout.cardWidth,
                  height: layout.cardHeight,
                  left,
                  zIndex: idx + 1,
                }}
              >
                <HandCardFaceArt cardId={cardId} />
              </div>
            )
          })}
        </div>

        {handScrolls && (
          <span
            aria-hidden="true"
            className={styles.scrollSpacer}
            style={{ width: handWidth + 2 * layout.startX }}
          />
        )}
      </div>
    </section>
  )
}
