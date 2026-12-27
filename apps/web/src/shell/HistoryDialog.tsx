import { useMemo, useState } from 'react'
import { AlertCircle, LocateFixed, Play, X } from 'lucide-react'
import { HistoryReplay, type LoadReplay } from './HistoryReplay'
import { suit, type Group, type RoomView } from '@thodjod/shared'
import { cardShortLabel, suitInfo } from '../table/model'
import { formatClockTime, formatRelativeTime } from './utils'
import dialogStyles from './Dialogs.module.css'
import historyStyles from './History.module.css'

const TOTAL_CARDS = 156

export type HistoryEntry = RoomView['history'][number]
export type LocateStatus = 'intact' | 'changed' | 'partial' | 'missing'

export type LocateResult = {
  played: number[]
  cards: number[]
  missing: number[]
  status: LocateStatus
  message: string
  hint: string
}

function isValidCardId(id: number): boolean {
  return Number.isInteger(id) && id >= 0 && id < TOTAL_CARDS
}

function uniqueValidCards(cards: readonly number[] | undefined): number[] {
  if (!cards || cards.length === 0) return []
  const seen = new Set<number>()
  const result: number[] = []
  for (const id of cards) {
    if (!isValidCardId(id) || seen.has(id)) continue
    seen.add(id)
    result.push(id)
  }
  return result
}

function sameCardSet(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false
  const setB = new Set(b)
  if (setB.size !== b.length) return false
  for (const id of a) {
    if (!setB.has(id)) return false
  }
  return true
}

function formatCardList(cards: readonly number[]): string {
  return cards.map(cardShortLabel).join(', ')
}

export function locateHistoryEntry(
  entry: HistoryEntry,
  board: readonly Group[] | null | undefined,
): LocateResult | null {
  const played = uniqueValidCards(entry.cards)
  if (played.length === 0) return null

  const boardMap = new Map<number, { groupIndex: number; cards: readonly number[] }>()
  if (board) {
    for (let groupIndex = 0; groupIndex < board.length; groupIndex++) {
      const group = board[groupIndex]!
      for (const cardId of group.cards) {
        if (isValidCardId(cardId) && !boardMap.has(cardId)) {
          boardMap.set(cardId, { groupIndex, cards: group.cards })
        }
      }
    }
  }

  const found: number[] = []
  const missing: number[] = []
  const currentGroupIndices = new Set<number>()
  const originalGroupIndices = new Set<number>()
  let groupChanged = false

  for (const cardId of played) {
    const loc = boardMap.get(cardId)
    if (!loc) {
      missing.push(cardId)
      continue
    }
    found.push(cardId)
    currentGroupIndices.add(loc.groupIndex)
    const originalGroupIndex = entry.groups?.findIndex((group) => group.includes(cardId)) ?? -1
    if (originalGroupIndex !== -1) {
      originalGroupIndices.add(originalGroupIndex)
      const originalGroup = entry.groups![originalGroupIndex]!
      if (!sameCardSet(originalGroup, loc.cards)) {
        groupChanged = true
      }
    }
  }

  const expectedGroupCount = originalGroupIndices.size > 0 ? originalGroupIndices.size : 1
  const splitAcrossMelds =
    found.length > 1 &&
    currentGroupIndices.size > 1 &&
    currentGroupIndices.size > expectedGroupCount
  if (splitAcrossMelds) {
    groupChanged = true
  }

  if (found.length === 0) {
    const allLabels = formatCardList(played)
    const hasBoard = Boolean(board && board.length > 0)
    const verb = played.length === 1 ? 'is' : 'are'
    const phrase = hasBoard ? 'no longer on the board' : 'not on the board'
    return {
      played,
      cards: [],
      missing,
      status: 'missing',
      hint: 'Not on board',
      message: `${allLabels} ${verb} ${phrase}.`,
    }
  }

  const foundLabels = formatCardList(found)

  if (missing.length > 0) {
    const missingLabels = formatCardList(missing)
    const missingVerb = missing.length === 1 ? 'is' : 'are'
    return {
      played,
      cards: found,
      missing,
      status: 'partial',
      hint: `${found.length} of ${played.length} on board`,
      message: `Located ${found.length} of ${played.length} cards (${foundLabels}) — ${missingLabels} ${missingVerb} no longer on the board.`,
    }
  }

  if (groupChanged) {
    if (splitAcrossMelds) {
      return {
        played,
        cards: found,
        missing: [],
        status: 'changed',
        hint: `Split (${currentGroupIndices.size} melds)`,
        message: `Located ${foundLabels} — split across ${currentGroupIndices.size} melds since played.`,
      }
    }
    const possessive =
      found.length === 1
        ? 'its meld has changed since it was played'
        : 'their meld has changed since played'
    return {
      played,
      cards: found,
      missing: [],
      status: 'changed',
      hint: 'Meld changed',
      message: `Located ${foundLabels} — ${possessive}.`,
    }
  }

  return {
    played,
    cards: found,
    missing: [],
    status: 'intact',
    hint: 'Locate',
    message: `Located ${foundLabels} on the board.`,
  }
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
  const [selected, select] = useState<{ turn: number; text: string }>()

  const items = useMemo(() => {
    const reversed = [...room.history].reverse()
    return reversed.map((entry, idx) => ({
      key: `${entry.at}-${reversed.length - idx}`,
      entry,
      located: locateHistoryEntry(entry, board),
    }))
  }, [room.history, board])

  const hasClickablePlays = items.some((item) => item.located !== null)

  return (
    <div
      className={dialogStyles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={dialogStyles.drawer}
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-dialog-title"
      >
        <div className={dialogStyles.dialogHead}>
          <h2 id="history-dialog-title" className={dialogStyles.dialogTitle}>
            History
          </h2>
          <button
            type="button"
            className={dialogStyles.closeBtn}
            onClick={onClose}
            aria-label="Close history"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className={dialogStyles.body}>
          {items.length === 0 ? (
            <p className={dialogStyles.emptyState}>No moves yet.</p>
          ) : (
            <div className={dialogStyles.section}>
              <div className={historyStyles.sectionHeader}>
                <span className={dialogStyles.sectionTitle}>Latest first</span>
                {hasClickablePlays && (
                  <p className={historyStyles.hint}>
                    Select a play to highlight those cards on the table.
                  </p>
                )}
              </div>

              <ol className={dialogStyles.list}>
                {items.map(({ key, entry, located }) => {
                  const turn = entry.replayTurn
                  const replayButton = replay && turn !== undefined && (
                    <button
                      type="button"
                      className={historyStyles.replay}
                      onClick={() => select({ turn, text: entry.text })}
                    >
                      <Play size={12} aria-hidden="true" /> Replay
                    </button>
                  )
                  if (!located) {
                    return (
                      <li key={key} className={dialogStyles.historyRow}>
                        <span className={dialogStyles.historyText}>{entry.text}</span>
                        <time
                          className={dialogStyles.historyTime}
                          dateTime={new Date(entry.at).toISOString()}
                          title={formatClockTime(entry.at)}
                        >
                          {formatRelativeTime(entry.at, room.now)}
                        </time>
                        {replayButton}
                      </li>
                    )
                  }

                  const cueClass =
                    located.status === 'missing'
                      ? `${historyStyles.locateCue} ${historyStyles.locateCueMissing}`
                      : located.status === 'changed' || located.status === 'partial'
                        ? `${historyStyles.locateCue} ${historyStyles.locateCueChanged}`
                        : historyStyles.locateCue

                  return (
                    <li key={key} className={historyStyles.entryItem}>
                      <button
                        type="button"
                        className={historyStyles.entryBtn}
                        onClick={() => onLocate(located.cards, located.message)}
                      >
                        <span className={historyStyles.entryTop}>
                          <span className={dialogStyles.historyText}>{entry.text}</span>
                          <time
                            className={dialogStyles.historyTime}
                            dateTime={new Date(entry.at).toISOString()}
                            title={formatClockTime(entry.at)}
                          >
                            {formatRelativeTime(entry.at, room.now)}
                          </time>
                        </span>

                        <span className={historyStyles.entryMeta}>
                          <span className={historyStyles.cardChips} aria-hidden="true">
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
                          </span>

                          <span className={cueClass}>
                            {located.status === 'missing' ? (
                              <AlertCircle size={12} aria-hidden="true" />
                            ) : (
                              <LocateFixed size={12} aria-hidden="true" />
                            )}
                            <span>{located.hint}</span>
                          </span>
                        </span>
                      </button>
                      {replayButton}
                    </li>
                  )
                })}
              </ol>
            </div>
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
