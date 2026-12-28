import { playerColors, type Avatar, type PlayerColor, type RoomView } from '@thodjod/shared'
import { ordinal, sortFinalStandings } from './utils'

export type StandingPlayer = RoomView['players'][number]

export type RankGroup = {
  rank: number | null
  tied: boolean
  label: string
  players: StandingPlayer[]
}

export type PodiumLayout =
  | {
      kind: 'classic'
      first: StandingPlayer
      second: StandingPlayer | null
      third: StandingPlayer | null
    }
  | { kind: 'tied-first'; players: StandingPlayer[] }
  | { kind: 'none' }

export type FinalStandingsModel = {
  podium: PodiumLayout
  runnerGroups: RankGroup[]
}

const COLOR_NAME_BY_HEX = new Map<PlayerColor, string>(
  Object.entries(playerColors).map(([name, hex]) => [hex, name]),
)

export function getPlayerColorName(color: PlayerColor): string {
  return COLOR_NAME_BY_HEX.get(color) ?? 'Seat'
}

export function formatAvatarName(avatar: Avatar): string {
  return avatar.charAt(0).toUpperCase() + avatar.slice(1)
}

export function formatCardsLeft(count: number): string {
  if (count === 0) return 'Finished'
  return `${count} ${count === 1 ? 'card' : 'cards'} left`
}

export function formatRankGroupLabel(rank: number | null, tied: boolean): string {
  if (rank === null) return 'Unranked'
  if (tied) return `Joint ${ordinal(rank)} · Tie`
  return `${ordinal(rank)} place`
}

/**
 * Group players by their server-assigned rank without inventing numeric places.
 * Players with `rank === null` stay in an explicit Unranked group at the end.
 */
export function groupPlayersByRank(players: readonly StandingPlayer[]): RankGroup[] {
  const byRank = new Map<number | null, StandingPlayer[]>()
  for (const player of sortFinalStandings([...players])) {
    const key = player.rank ?? null
    const bucket = byRank.get(key)
    if (bucket) {
      bucket.push(player)
    } else {
      byRank.set(key, [player])
    }
  }

  return Array.from(byRank, ([rank, groupPlayers]) => {
    const tied = rank !== null && groupPlayers.length > 1
    return {
      rank,
      tied,
      label: formatRankGroupLabel(rank, tied),
      players: groupPlayers,
    }
  })
}

/**
 * Build a fair Illustrated Podium layout honoring competition ranks:
 * - Never invents places for missing ranks.
 * - Never splits a tied rank group between the podium and runner strip.
 * - Supports 2-8 players and arbitrary tie combinations.
 */
export function buildFinalStandings(players: readonly StandingPlayer[]): FinalStandingsModel {
  const groups = groupPlayersByRank(players)
  const firstGroup = groups[0]

  if (!firstGroup || firstGroup.rank !== 1) {
    return {
      podium: { kind: 'none' },
      runnerGroups: groups,
    }
  }

  // Multiple players tied for 1st: show equal-height champion plinths up to 3,
  // or keep everyone together in the runner grid if 4+ share 1st place.
  if (firstGroup.players.length > 1) {
    if (firstGroup.players.length <= 3) {
      return {
        podium: { kind: 'tied-first', players: firstGroup.players },
        runnerGroups: groups.slice(1),
      }
    }
    return {
      podium: { kind: 'none' },
      runnerGroups: groups,
    }
  }

  const first = firstGroup.players[0]!
  let consumed = 1
  let second: StandingPlayer | null = null
  let third: StandingPlayer | null = null

  const maybeSecond = groups[consumed]
  if (maybeSecond && maybeSecond.rank === 2 && maybeSecond.players.length === 1) {
    second = maybeSecond.players[0]!
    consumed += 1

    const maybeThird = groups[consumed]
    if (maybeThird && maybeThird.rank === 3 && maybeThird.players.length === 1) {
      third = maybeThird.players[0]!
      consumed += 1
    }
  }

  return {
    podium: { kind: 'classic', first, second, third },
    runnerGroups: groups.slice(consumed),
  }
}
