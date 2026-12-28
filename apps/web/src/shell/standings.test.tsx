import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { playerColors, type Avatar, type PlayerColor, type RoomView } from '@thodjod/shared'
import { FinalStandings } from './FinalStandings'
import {
  buildFinalStandings,
  formatCardsLeft,
  formatRankGroupLabel,
  getPlayerColorName,
  groupPlayersByRank,
  type StandingPlayer,
} from './standings'

function makePlayer(
  id: string,
  name: string,
  rank: number | null,
  count: number,
  avatar: Avatar = 'fox',
  color: PlayerColor = playerColors.Honey,
): StandingPlayer {
  return { id, name, color, avatar, connected: true, count, rank }
}

function makeRoom(overrides: Partial<RoomView> = {}): RoomView {
  const players = overrides.players ?? [
    makePlayer('maya', 'Maya Chen', 1, 0, 'fox', playerColors.Honey),
    makePlayer('leo', 'Leo Park', 2, 0, 'owl', playerColors.Sky),
    makePlayer('sam', 'Sam Rivera', 3, 0, 'frog', playerColors.Sage),
    makePlayer('alex', 'Alex Morgan', 4, 2, 'bear', playerColors.Blush),
    makePlayer('nia', 'Nia Shah', 4, 2, 'bunny', playerColors.Lavender),
    makePlayer('theo', 'Theo Kim', 6, 5, 'penguin', playerColors.Teal),
  ]

  return {
    code: 'ABCDE',
    version: 12,
    now: 1_000_000,
    gameStartedAt: 1_000_000 - (32 * 60 + 48) * 1000,
    gameEndedAt: 1_000_000,
    me: 'alex',
    host: 'maya',
    locked: false,
    handSize: 16,
    timer: { seconds: 60, mode: 'grace' },
    players,
    history: [],
    game: {
      board: [],
      hand: [],
      active: null,
      turn: 42,
      canUndo: false,
      dirty: false,
      valid: true,
      pileCount: 0,
      deadline: null,
      skipAt: null,
    },
    ...overrides,
  }
}

describe('standings grouping and podium layout', () => {
  it('builds the mockup 6-player layout with joint 4th tie and 6th place', () => {
    const model = buildFinalStandings(makeRoom().players)
    expect(model.podium.kind).toBe('classic')
    if (model.podium.kind === 'classic') {
      expect(model.podium.first.id).toBe('maya')
      expect(model.podium.second?.id).toBe('leo')
      expect(model.podium.third?.id).toBe('sam')
    }
    expect(model.runnerGroups.map((g) => [g.label, g.players.map((p) => p.id)])).toEqual([
      ['Joint 4th · Tie', ['alex', 'nia']],
      ['6th place', ['theo']],
    ])
  })

  it('handles 2 players without inventing a 3rd plinth', () => {
    const model = buildFinalStandings([
      makePlayer('p1', 'One', 1, 0),
      makePlayer('p2', 'Two', 2, 3),
    ])
    expect(model.podium.kind).toBe('classic')
    if (model.podium.kind === 'classic') {
      expect(model.podium.first.id).toBe('p1')
      expect(model.podium.second?.id).toBe('p2')
      expect(model.podium.third).toBeNull()
    }
    expect(model.runnerGroups).toEqual([])
  })

  it('gives tied 1st-place players equal podium status without inventing 2nd', () => {
    const model = buildFinalStandings([
      makePlayer('a', 'Asha', 1, 0),
      makePlayer('b', 'Ben', 1, 0),
      makePlayer('c', 'Cora', 3, 4),
    ])
    expect(model.podium.kind).toBe('tied-first')
    if (model.podium.kind === 'tied-first') {
      expect(model.podium.players.map((p) => p.id)).toEqual(['a', 'b'])
    }
    expect(model.runnerGroups.map((g) => [g.rank, g.label])).toEqual([[3, '3rd place']])
  })

  it('does not split tied 3rd-place players across podium and runner strip', () => {
    const model = buildFinalStandings([
      makePlayer('a', 'Asha', 1, 0),
      makePlayer('b', 'Ben', 2, 0),
      makePlayer('c', 'Cora', 3, 2),
      makePlayer('d', 'Dev', 3, 2),
      makePlayer('e', 'Eli', 5, 6),
    ])
    expect(model.podium.kind).toBe('classic')
    if (model.podium.kind === 'classic') {
      expect(model.podium.first.id).toBe('a')
      expect(model.podium.second?.id).toBe('b')
      expect(model.podium.third).toBeNull()
    }
    expect(model.runnerGroups.map((g) => [g.label, g.players.map((p) => p.id)])).toEqual([
      ['Joint 3rd · Tie', ['c', 'd']],
      ['5th place', ['e']],
    ])
  })

  it('does not split tied 2nd-place players or invent a 3rd place', () => {
    const model = buildFinalStandings([
      makePlayer('a', 'Asha', 1, 0),
      makePlayer('b', 'Ben', 2, 1),
      makePlayer('c', 'Cora', 2, 1),
      makePlayer('d', 'Dev', 4, 5),
    ])
    expect(model.podium.kind).toBe('classic')
    if (model.podium.kind === 'classic') {
      expect(model.podium.first.id).toBe('a')
      expect(model.podium.second).toBeNull()
      expect(model.podium.third).toBeNull()
    }
    expect(model.runnerGroups.map((g) => g.label)).toEqual(['Joint 2nd · Tie', '4th place'])
  })

  it('keeps 4+ tied 1st-place players together in an equal list with no crown bias', () => {
    const players = Array.from({ length: 8 }, (_, i) =>
      makePlayer(`p${i}`, `Player ${i}`, i < 4 ? 1 : 5, i < 4 ? 0 : 3),
    )
    const model = buildFinalStandings(players)
    expect(model.podium.kind).toBe('none')
    expect(model.runnerGroups.map((g) => [g.label, g.players.length])).toEqual([
      ['Joint 1st · Tie', 4],
      ['Joint 5th · Tie', 4],
    ])
  })

  it('never invents numeric places for unranked players', () => {
    const groups = groupPlayersByRank([
      makePlayer('a', 'Asha', 1, 0),
      makePlayer('b', 'Ben', null, 3),
      makePlayer('c', 'Cora', null, 1),
    ])
    expect(groups.map((g) => [g.rank, g.label, g.players.map((p) => p.id)])).toEqual([
      [1, '1st place', ['a']],
      [null, 'Unranked', ['c', 'b']],
    ])
    expect(formatRankGroupLabel(null, false)).toBe('Unranked')
  })

  it('handles 8 players with unique ranks and formats counts and seat metadata', () => {
    const players = Array.from({ length: 8 }, (_, i) =>
      makePlayer(`p${i + 1}`, `Player ${i + 1}`, i + 1, i < 3 ? 0 : i - 2),
    )
    const model = buildFinalStandings(players)
    expect(model.podium.kind).toBe('classic')
    expect(model.runnerGroups).toHaveLength(5)
    expect(formatCardsLeft(0)).toBe('Finished')
    expect(formatCardsLeft(1)).toBe('1 card left')
    expect(formatCardsLeft(5)).toBe('5 cards left')
    expect(getPlayerColorName(playerColors.Sky)).toBe('Sky')
  })
})

describe('FinalStandings rendering', () => {
  it('renders accurate game runtime, avatar colors, controls, and host Play again', () => {
    const room = makeRoom({ me: 'maya', host: 'maya' })
    const html = renderToStaticMarkup(
      <FinalStandings
        room={room}
        send={vi.fn()}
        pending={false}
        connected
        peeking={false}
        onSetPeeking={vi.fn()}
        onReview={vi.fn()}
      />,
    )

    expect(html).toContain('role="dialog"')
    expect(html).toContain('Final standings')
    expect(html).toContain('32:48')
    expect(html).toContain('PT1968S')
    expect(html).toContain('6 players')
    expect(html).toContain('Honey · Fox')
    expect(html).toContain('Sky · Owl')
    expect(html).toContain('Sage · Frog')
    expect(html).toContain(`color="${playerColors.Honey}"`)
    expect(html).toContain('Joint 4th · Tie')
    expect(html).toContain('6th place')
    expect(html).toContain('View board')
    expect(html).toContain('Miss Review')
    expect(html).toContain('Leave room')
    expect(html).toContain('Play again')
    expect(html).not.toContain('Waiting for host to play again')
    // DOM order puts 1st before 2nd before 3rd for accessibility
    expect(html.indexOf('Maya Chen')).toBeLessThan(html.indexOf('Leo Park'))
    expect(html.indexOf('Leo Park')).toBeLessThan(html.indexOf('Sam Rivera'))
  })

  it('hides Play again and shows waiting copy for non-host players', () => {
    const room = makeRoom({ me: 'alex', host: 'maya' })
    const html = renderToStaticMarkup(
      <FinalStandings
        room={room}
        send={vi.fn()}
        pending={false}
        connected
        peeking={false}
        onSetPeeking={vi.fn()}
        onReview={vi.fn()}
      />,
    )

    expect(html).not.toContain('>Play again<')
    expect(html).toContain('Waiting for host to play again')
    expect(html).toContain('You')
    expect(html).toContain('2 cards left')
    expect(html).toContain('5 cards left')
  })

  it('renders the floating Show final standings pill while peeking', () => {
    const html = renderToStaticMarkup(
      <FinalStandings
        room={makeRoom()}
        send={vi.fn()}
        pending={false}
        connected
        peeking
        onSetPeeking={vi.fn()}
        onReview={vi.fn()}
      />,
    )

    expect(html).toContain('Show final standings')
    expect(html).not.toContain('role="dialog"')
  })

  it('does not render invented rank badges for unranked players', () => {
    const room = makeRoom({
      players: [
        makePlayer('a', 'Alexandria Montgomery-Wu', null, 4, 'koala', playerColors.Rose),
        makePlayer('b', 'Bartholomew Featherstone', null, 1, 'otter', playerColors.Ochre),
      ],
      me: 'a',
      host: 'b',
    })
    const html = renderToStaticMarkup(
      <FinalStandings
        room={room}
        send={vi.fn()}
        pending={false}
        connected
        peeking={false}
        onSetPeeking={vi.fn()}
        onReview={vi.fn()}
      />,
    )

    expect(html).toContain('Unranked')
    expect(html).toContain('Alexandria Montgomery-Wu')
    expect(html).toContain('1 card left')
    expect(html).not.toContain('1st')
    expect(html).not.toContain('2nd')
  })
})
