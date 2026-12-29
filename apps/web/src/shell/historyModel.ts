import type { Group, RoomView } from '@thodjod/shared'
import { cardShortLabel } from '../table/model'
import { ordinal } from './utils'

const TOTAL_CARDS = 156

type HistoryEntryKind = NonNullable<HistoryEntry['kind']>
export type ResolvedHistoryKind = HistoryEntryKind | 'system'
export type HistoryFilter = 'all' | 'plays' | 'draws'
export type HistoryPlayer = RoomView['players'][number]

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

export type ResolvedHistoryItem = {
  key: string
  entry: HistoryEntry
  kind: ResolvedHistoryKind
  turn: number | undefined
  player: HistoryPlayer | null
  actorName: string | null
  isMe: boolean
  place: number | undefined
  actionText: string
  subNote: string | null
  located: LocateResult | null
  drawnCard: number | null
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

export function formatShortClockTime(at: number): string {
  return new Date(at).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })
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
        hint: `Split (${currentGroupIndices.size} sets)`,
        message: `Located ${foundLabels} — split across ${currentGroupIndices.size} sets since played.`,
      }
    }
    const possessive =
      found.length === 1
        ? 'its set has changed since it was played'
        : 'their set has changed since played'
    return {
      played,
      cards: found,
      missing: [],
      status: 'changed',
      hint: 'Set changed',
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

const SKIP_RE = / was skipped and drew a card(?:\s+[—-]\s+starting board restored)?$/
const AUTO_RE = / drew automatically(?:\s+[—-]\s+starting board restored)?$/
const DRAW_RE = / drew a card(?:\s+[—-]\s+starting board restored)?$/
const EMPTY_PILE_RE = /^The draw pile is empty(?:\s+[—-]\s+starting board restored)?$/
const PLAYED_RE = /^(.+?) played(?: .+)?$/
const PLACED_RE = /^(.+?) placed #(\d+)$/
const ACTOR_ACTION_RE =
  /^(.+?) (?:was skipped and drew a card|drew automatically|drew a card|played|placed #\d+|joined|left|is now host|was removed)(?:$|\s)/

export function resolveEntryKind(entry: HistoryEntry): ResolvedHistoryKind {
  if (entry.kind) return entry.kind
  if (uniqueValidCards(entry.cards).length > 0) return 'play'
  const text = entry.text
  if (SKIP_RE.test(text)) return 'skip'
  if (AUTO_RE.test(text)) return 'auto'
  if (DRAW_RE.test(text) || EMPTY_PILE_RE.test(text)) return 'draw'
  if (PLAYED_RE.test(text)) return 'play'
  return 'system'
}

function resolvePlace(entry: HistoryEntry): number | undefined {
  if (typeof entry.place === 'number' && Number.isInteger(entry.place) && entry.place >= 1) {
    return entry.place
  }
  const match = PLACED_RE.exec(entry.text)
  if (!match) return undefined
  const parsed = Number.parseInt(match[2]!, 10)
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : undefined
}

function resolveActor(
  entry: HistoryEntry,
  players: readonly HistoryPlayer[],
): { player: HistoryPlayer | null; actorName: string | null } {
  if (entry.playerId) {
    const byId = players.find((p) => p.id === entry.playerId) ?? null
    if (byId) return { player: byId, actorName: byId.name }
  }

  // Match longest player name prefix followed by a space to avoid partial prefix collisions.
  const sortedPlayers = [...players].sort((a, b) => b.name.length - a.name.length)
  for (const candidate of sortedPlayers) {
    if (entry.text.startsWith(`${candidate.name} `)) {
      return { player: candidate, actorName: candidate.name }
    }
  }

  const match = ACTOR_ACTION_RE.exec(entry.text)
  if (match) {
    const extracted = match[1]!
    const byName = players.find((p) => p.name === extracted) ?? null
    return { player: byName, actorName: byName?.name ?? extracted }
  }

  return { player: null, actorName: null }
}

function buildPlayActionText(
  entry: HistoryEntry,
  located: LocateResult | null,
  actorName: string | null,
  place: number | undefined,
): string {
  const finishSuffix = place !== undefined ? ` · finished ${ordinal(place)}` : ''
  if (!located) {
    // Legacy play entry without card IDs (e.g. "Alex played a card")
    if (actorName && entry.text.startsWith(`${actorName} `)) {
      const rest = entry.text.slice(actorName.length + 1).trim()
      if (rest.length > 0) {
        return `${rest[0]!.toUpperCase()}${rest.slice(1)}${finishSuffix}`
      }
    }
    return `${entry.text}${finishSuffix}`
  }

  const count = located.played.length
  const groups = entry.groups ?? []

  if (groups.length > 1) {
    return place !== undefined
      ? `Played final ${count} cards across ${groups.length} sets${finishSuffix}`
      : `Played ${count} cards across ${groups.length} sets`
  }

  if (count === 1) {
    return place !== undefined
      ? `Played final card to a set${finishSuffix}`
      : 'Played 1 card to a set'
  }

  const isWholeSet = groups.length === 1 && groups[0]!.length === count
  if (isWholeSet) {
    return place !== undefined
      ? `Played final ${count}-card set${finishSuffix}`
      : `Played a ${count}-card set`
  }

  return place !== undefined
    ? `Played final ${count} cards to a set${finishSuffix}`
    : `Played ${count} cards to a set`
}

function resolveDrawnCard(
  entry: HistoryEntry,
  kind: ResolvedHistoryKind,
  isMe: boolean,
): number | null {
  if (!isMe) return null
  if (kind !== 'draw' && kind !== 'auto' && kind !== 'skip') return null
  return typeof entry.drawnCard === 'number' && isValidCardId(entry.drawnCard)
    ? entry.drawnCard
    : null
}

function buildActionCopy(
  entry: HistoryEntry,
  kind: ResolvedHistoryKind,
  located: LocateResult | null,
  actorName: string | null,
  place: number | undefined,
  drawnCard: number | null,
): { actionText: string; subNote: string | null } {
  const boardRestored = /starting board restored$/i.test(entry.text)
  const emptyPile = /^The draw pile is empty/i.test(entry.text)

  if (kind === 'play') {
    return {
      actionText: buildPlayActionText(entry, located, actorName, place),
      subNote: null,
    }
  }

  if (kind === 'draw') {
    if (emptyPile) {
      return {
        actionText: boardRestored ? 'Draw pile empty · starting board restored' : 'Draw pile empty',
        subNote: null,
      }
    }
    return {
      actionText: boardRestored
        ? 'Drew 1 card from pile · starting board restored'
        : 'Drew 1 card from pile',
      subNote: drawnCard !== null ? 'Only visible to you' : 'Private draw',
    }
  }

  if (kind === 'skip') {
    if (emptyPile) {
      return {
        actionText: boardRestored
          ? 'Timed out · skipped turn · starting board restored'
          : 'Timed out · skipped turn',
        subNote: 'Draw pile empty',
      }
    }
    return {
      actionText: boardRestored
        ? 'Timed out · skipped turn · starting board restored'
        : 'Timed out · skipped turn',
      subNote:
        drawnCard !== null ? 'Auto-drew · only visible to you' : 'Auto-drew 1 card (private)',
    }
  }

  if (kind === 'auto') {
    if (emptyPile) {
      return {
        actionText: boardRestored
          ? 'Timed out · starting board restored'
          : 'Timed out · draw pile empty',
        subNote: null,
      }
    }
    return {
      actionText: boardRestored ? 'Timed out · starting board restored' : 'Timed out',
      subNote:
        drawnCard !== null ? 'Auto-drew · only visible to you' : 'Auto-drew 1 card (private)',
    }
  }

  // System event
  if (place !== undefined) {
    return {
      actionText: `Finished ${ordinal(place)}`,
      subNote: null,
    }
  }

  return {
    actionText: entry.text,
    subNote: null,
  }
}

export function resolveHistoryItems(
  history: readonly HistoryEntry[],
  board: readonly Group[] | null | undefined,
  players: readonly HistoryPlayer[],
  me: string,
): ResolvedHistoryItem[] {
  // A finishing play and its separate placement log represent one ledger row.
  const reversed = history
    .filter((entry, index) => {
      const prior = history[index - 1]
      return !(
        entry.place &&
        !entry.kind &&
        prior?.kind === 'play' &&
        prior.playerId === entry.playerId &&
        prior.place === entry.place &&
        prior.at === entry.at
      )
    })
    .reverse()
  return reversed.map((entry, idx) => {
    const kind = resolveEntryKind(entry)
    const located = locateHistoryEntry(entry, board)
    const { player, actorName } = resolveActor(entry, players)
    const isMe = Boolean(player && player.id === me)
    const place = resolvePlace(entry)
    const drawnCard = resolveDrawnCard(entry, kind, isMe)
    const turn =
      typeof entry.turn === 'number' && Number.isInteger(entry.turn) && entry.turn > 0
        ? entry.turn
        : typeof entry.replayTurn === 'number' &&
            Number.isInteger(entry.replayTurn) &&
            entry.replayTurn > 0
          ? entry.replayTurn
          : undefined
    const { actionText, subNote } = buildActionCopy(
      entry,
      kind,
      located,
      actorName,
      place,
      drawnCard,
    )

    return {
      key: `${entry.at}-${reversed.length - idx}`,
      entry,
      kind,
      turn,
      player,
      actorName,
      isMe,
      place,
      actionText,
      subNote,
      located,
      drawnCard,
    }
  })
}

export function matchesHistoryFilter(item: ResolvedHistoryItem, filter: HistoryFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'plays') return item.kind === 'play'
  return item.kind === 'draw' || item.kind === 'auto' || item.kind === 'skip'
}

export function countHistoryCategories(items: readonly ResolvedHistoryItem[]): {
  all: number
  plays: number
  draws: number
  turns: number
} {
  let plays = 0
  let draws = 0
  for (const item of items) {
    if (item.kind === 'play') plays++
    else if (item.kind === 'draw' || item.kind === 'auto' || item.kind === 'skip') draws++
  }
  return {
    all: items.length,
    plays,
    draws,
    turns: plays + draws,
  }
}
