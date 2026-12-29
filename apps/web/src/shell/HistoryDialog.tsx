import { useMemo, useState } from 'react'
import { AlertCircle, Clock, EyeOff, LocateFixed, Play, Trophy, X } from 'lucide-react'
import { suit, type RoomView } from '@thodjod/shared'
import { cardAriaLabel, cardShortLabel, suitInfo } from '../table/model'
import { HistoryReplay, type LoadReplay } from './HistoryReplay'
import { PlayerAvatar } from './PlayerAvatar'
import { formatClockTime, formatRelativeTime, ordinal } from './utils'
import {
  countHistoryCategories,
  formatShortClockTime,
  locateHistoryEntry,
  matchesHistoryFilter,
  resolveHistoryItems,
  type HistoryEntry,
  type HistoryFilter,
  type HistoryPlayer,
  type LocateResult,
  type LocateStatus,
} from './historyModel'
import dialogStyles from './Dialogs.module.css'
import historyStyles from './History.module.css'

export {
  locateHistoryEntry,
  type HistoryEntry,
  type HistoryFilter,
  type HistoryPlayer,
  type LocateResult,
  type LocateStatus,
}

export function HistoryDialog({
  room,
  replay,
  clockOffset = 0,
  onClose,
  onLocate,
}: {
  room: RoomView
  replay?: LoadReplay
  clockOffset?: number
  onClose: () => void
  onLocate: (cards: number[], message: string) => void
}) {
  const board = room.game?.board ?? null
  const [filter, setFilter] = useState<HistoryFilter>('all')
  const [selected, select] = useState<{ turn: number; text: string }>()

  const items = useMemo(
    () => resolveHistoryItems(room.history, board, room.players, room.me),
    [room.history, board, room.players, room.me],
  )

  const counts = useMemo(() => countHistoryCategories(items), [items])
  const visibleItems = useMemo(
    () => items.filter((item) => matchesHistoryFilter(item, filter)),
    [items, filter],
  )
  const hasClickablePlays = items.some((item) => item.located !== null)

  const subtitle =
    counts.turns > 0
      ? `${counts.turns} ${counts.turns === 1 ? 'turn' : 'turns'} · Latest first`
      : 'Latest first'

  const tabs: { id: HistoryFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'plays', label: 'Plays', count: counts.plays },
    { id: 'draws', label: 'Draws', count: counts.draws },
  ]

  const emptyMessage =
    items.length === 0
      ? 'No moves yet.'
      : filter === 'plays'
        ? 'No plays yet.'
        : filter === 'draws'
          ? 'No draws yet.'
          : 'No moves yet.'

  return (
    <div
      className={dialogStyles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={`${dialogStyles.drawer} ${historyStyles.drawer}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-dialog-title"
      >
        <div
          className={`${historyStyles.ledgerHeader} ${
            items.length === 0 ? historyStyles.ledgerHeaderEmpty : ''
          }`}
        >
          <div className={historyStyles.headerTop}>
            <div className={historyStyles.titleGroup}>
              <h2 id="history-dialog-title" className={dialogStyles.dialogTitle}>
                History
              </h2>
              {items.length > 0 && <span className={historyStyles.headerSub}>{subtitle}</span>}
            </div>
            <button
              type="button"
              className={dialogStyles.closeBtn}
              onClick={onClose}
              aria-label="Close history"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          {items.length > 0 && (
            <div className={historyStyles.filterBar}>
              <div className={historyStyles.filterTabs} role="tablist" aria-label="Filter history">
                {tabs.map((tab) => {
                  const active = filter === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`${historyStyles.filterTab} ${active ? historyStyles.filterTabActive : ''}`}
                      onClick={() => setFilter(tab.id)}
                    >
                      <span>{tab.label}</span>
                      <span className={historyStyles.filterCount}>{tab.count}</span>
                    </button>
                  )
                })}
              </div>
              {hasClickablePlays && (
                <span className={historyStyles.headerHint}>Click Locate to highlight sets</span>
              )}
            </div>
          )}
        </div>

        <div className={historyStyles.ledgerBody}>
          {visibleItems.length === 0 ? (
            <p className={dialogStyles.emptyState}>{emptyMessage}</p>
          ) : (
            <ol className={historyStyles.ledgerList}>
              {visibleItems.map((item) => {
                const {
                  entry,
                  kind,
                  turn,
                  player,
                  actorName,
                  isMe,
                  place,
                  actionText,
                  subNote,
                  drawnCard,
                } = item
                const located = item.located
                const replayTurn = entry.replayTurn
                const replayButton = replay && replayTurn !== undefined && (
                  <button
                    type="button"
                    className={historyStyles.replayBtn}
                    onClick={() => select({ turn: replayTurn, text: entry.text })}
                  >
                    <Play size={12} aria-hidden="true" />
                    <span>Replay</span>
                  </button>
                )

                const isPlaced = place !== undefined
                const isSystem = kind === 'system'
                const showActorRow = Boolean(player || actorName) && (!isSystem || isPlaced)

                const rowClassName = [
                  historyStyles.ledgerRow,
                  isPlaced ? historyStyles.ledgerRowPlaced : '',
                  isSystem && !isPlaced ? historyStyles.ledgerRowSystem : '',
                ]
                  .filter(Boolean)
                  .join(' ')

                const statusClass =
                  located?.status === 'missing'
                    ? `${historyStyles.statusNote} ${historyStyles.statusNoteMissing}`
                    : `${historyStyles.statusNote} ${historyStyles.statusNoteChanged}`

                return (
                  <li key={item.key} className={rowClassName}>
                    <div className={historyStyles.gutter}>
                      {turn !== undefined ? (
                        <span
                          className={`${historyStyles.turnTag} ${
                            isPlaced ? historyStyles.turnTagPlaced : ''
                          }`}
                        >
                          T{turn}
                        </span>
                      ) : (
                        isSystem && <span className={historyStyles.systemDot} aria-hidden="true" />
                      )}
                      <span className={historyStyles.relTime}>
                        {formatRelativeTime(entry.at, room.now)}
                      </span>
                    </div>

                    <div className={historyStyles.entryContent}>
                      {showActorRow ? (
                        <div className={historyStyles.actorRow}>
                          <div className={historyStyles.actorIdentity}>
                            {player ? (
                              <span className={historyStyles.avatarWrap}>
                                <PlayerAvatar player={player} />
                              </span>
                            ) : (
                              actorName && (
                                <span className={historyStyles.avatarFallback} aria-hidden="true">
                                  {actorName[0]?.toUpperCase() ?? '?'}
                                </span>
                              )
                            )}
                            <span className={historyStyles.actorName}>
                              {player?.name ?? actorName}
                            </span>
                            {isMe && <span className={historyStyles.youBadge}>You</span>}
                            {isPlaced && (
                              <span className={historyStyles.placeBadge}>
                                <Trophy size={11} aria-hidden="true" />
                                <span>{ordinal(place)}</span>
                              </span>
                            )}
                          </div>
                          <time
                            className={historyStyles.clockTime}
                            dateTime={new Date(entry.at).toISOString()}
                            title={formatClockTime(entry.at)}
                          >
                            {formatShortClockTime(entry.at)}
                          </time>
                        </div>
                      ) : (
                        <div className={historyStyles.systemRow}>
                          <span className={historyStyles.systemText}>{actionText}</span>
                          <time
                            className={historyStyles.clockTime}
                            dateTime={new Date(entry.at).toISOString()}
                            title={formatClockTime(entry.at)}
                          >
                            {formatShortClockTime(entry.at)}
                          </time>
                        </div>
                      )}

                      {showActorRow && (
                        <div
                          className={`${historyStyles.actionLine} ${
                            isPlaced ? historyStyles.actionLinePlaced : ''
                          }`}
                        >
                          {kind === 'draw' && (
                            <EyeOff
                              size={14}
                              className={historyStyles.actionIcon}
                              aria-hidden="true"
                            />
                          )}
                          {(kind === 'auto' || kind === 'skip') && (
                            <Clock
                              size={14}
                              className={historyStyles.actionIcon}
                              aria-hidden="true"
                            />
                          )}
                          <span>{actionText}</span>
                        </div>
                      )}

                      {(located || drawnCard !== null || subNote || replayButton) && (
                        <div className={historyStyles.footerRow}>
                          <div className={historyStyles.footerLeft}>
                            {located && (
                              <button
                                type="button"
                                className={historyStyles.cardPillsBtn}
                                aria-label={`Locate ${located.played.map(cardShortLabel).join(', ')}`}
                                onClick={() => onLocate(located.cards, located.message)}
                                title={located.message}
                              >
                                {located.played.map((cardId) => (
                                  <span
                                    key={cardId}
                                    className={`${historyStyles.cardChip} ${
                                      suitInfo(suit(cardId)).isRed ? historyStyles.cardChipRed : ''
                                    }`}
                                  >
                                    {cardShortLabel(cardId)}
                                  </span>
                                ))}
                              </button>
                            )}
                            {!located && drawnCard !== null && (
                              <span
                                className={`${historyStyles.cardChip} ${
                                  suitInfo(suit(drawnCard)).isRed ? historyStyles.cardChipRed : ''
                                }`}
                                title={cardAriaLabel(drawnCard)}
                              >
                                {cardShortLabel(drawnCard)}
                              </span>
                            )}
                            {located && located.status !== 'intact' && (
                              <span className={statusClass}>
                                {located.status === 'missing' && (
                                  <AlertCircle size={12} aria-hidden="true" />
                                )}
                                <span>{located.hint}</span>
                              </span>
                            )}
                            {!located && subNote && (
                              <span className={historyStyles.privateNote}>{subNote}</span>
                            )}
                          </div>

                          {(located || replayButton) && (
                            <div className={historyStyles.actionButtons}>
                              {located && (
                                <button
                                  type="button"
                                  className={`${historyStyles.locateBtn} ${
                                    located.status === 'missing' ? historyStyles.locateBtnMuted : ''
                                  }`}
                                  onClick={() => onLocate(located.cards, located.message)}
                                  title={located.message}
                                >
                                  <LocateFixed size={13} aria-hidden="true" />
                                  <span>Locate</span>
                                </button>
                              )}
                              {replayButton}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      </div>

      {selected && replay && room.game && (
        <HistoryReplay
          {...selected}
          room={room}
          clockOffset={clockOffset}
          load={replay}
          onBack={() => select(undefined)}
          onClose={onClose}
        />
      )}
    </div>
  )
}
