import { playerColors, type RoomView } from '@thodjod/shared'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { nextManualSelection, resolveSpectatorSelection, SpectatorHands } from './SpectatorHands'

function makeRoom(
  overrides?: Omit<Partial<RoomView>, 'game'> & {
    game?: Partial<NonNullable<RoomView['game']>> | null
  },
): RoomView {
  const baseGame: NonNullable<RoomView['game']> = {
    board: [],
    hand: [],
    spectatorHands: {
      mira: [1, 6, 10, 15, 17, 23, 29, 33, 42, 51],
      theo: [0, 14, 28, 41, 2, 16],
      nina: [3, 4, 5, 7, 8, 9, 11, 12, 18, 19, 20, 21, 22, 24],
    },
    active: 'mira',
    turn: 18,
    canUndo: false,
    dirty: false,
    valid: true,
    pileCount: 73,
    deadline: null,
    skipAt: null,
  }

  return {
    code: 'SPEC1',
    version: 10,
    now: 20_000,
    me: 'jay',
    host: 'jay',
    locked: false,
    handSize: 16,
    timer: { seconds: 60, mode: 'off' },
    players: [
      {
        id: 'jay',
        name: 'Jay',
        avatar: 'cat',
        color: playerColors.Honey,
        connected: true,
        count: 0,
        rank: 1,
      },
      {
        id: 'mira',
        name: 'Mira',
        avatar: 'bunny',
        color: playerColors.Blush,
        connected: true,
        count: 10,
        rank: null,
      },
      {
        id: 'theo',
        name: 'Theo',
        avatar: 'bear',
        color: playerColors.Sky,
        connected: true,
        count: 6,
        rank: null,
      },
      {
        id: 'nina',
        name: 'Nina',
        avatar: 'frog',
        color: playerColors.Sage,
        connected: false,
        count: 14,
        rank: null,
      },
    ],
    history: [],
    ...overrides,
    game: overrides?.game === null ? null : { ...baseGame, ...overrides?.game },
  }
}

describe('SpectatorHands selection logic', () => {
  it('follows the active player by default and when turns advance', () => {
    const ids = ['mira', 'theo', 'nina']
    expect(resolveSpectatorSelection(ids, 'mira', null)).toBe('mira')
    expect(resolveSpectatorSelection(ids, 'theo', null)).toBe('theo')
    expect(resolveSpectatorSelection(ids, 'nina', null)).toBe('nina')
  })

  it('preserves manual switch across turn changes and resumes follow when clicking active player', () => {
    const ids = ['mira', 'theo', 'nina']
    const manual = nextManualSelection('nina', 'mira')
    expect(manual).toBe('nina')
    expect(resolveSpectatorSelection(ids, 'mira', manual)).toBe('nina')
    expect(resolveSpectatorSelection(ids, 'theo', manual)).toBe('nina')

    // Clicking the currently active player resumes follow-active mode.
    const resumed = nextManualSelection('theo', 'theo')
    expect(resumed).toBeNull()
    expect(resolveSpectatorSelection(ids, 'theo', resumed)).toBe('theo')
    expect(resolveSpectatorSelection(ids, 'mira', resumed)).toBe('mira')
  })

  it('falls back gracefully when the manually selected or active player finishes or is removed', () => {
    // Nina finished or was removed -> falls back to active player (Theo).
    expect(resolveSpectatorSelection(['mira', 'theo'], 'theo', 'nina')).toBe('theo')
    // Active player not in list -> falls back to first remaining player.
    expect(resolveSpectatorSelection(['mira', 'theo'], 'ghost', null)).toBe('mira')
    // No remaining players -> null.
    expect(resolveSpectatorSelection([], 'mira', 'mira')).toBeNull()
  })
})

describe('SpectatorHands rendering', () => {
  it('renders finished rank, player tabs with real avatars/colors, Turn badge, and active player cards', () => {
    const room = makeRoom()
    const html = renderToStaticMarkup(<SpectatorHands room={room} />)

    expect(html).toContain('You finished 1st')
    expect(html).toContain('role="tablist"')
    expect(html).toContain('role="tabpanel"')
    expect(html).toContain('Mira’s hand')
    expect(html).toContain('data-player-id="mira"')
    expect(html).toContain('data-player-id="theo"')
    expect(html).toContain('data-player-id="nina"')
    expect(html).not.toContain('data-player-id="jay"')

    // Real avatar colors rendered via PlayerAvatar
    expect(html).toContain(`color="${playerColors.Blush}"`)
    expect(html).toContain(`color="${playerColors.Sky}"`)
    expect(html).toContain(`color="${playerColors.Sage}"`)

    // Active turn badge appears only on Mira, who is also selected by default
    expect(html).toContain('data-player-id="mira" data-selected="true" data-active-turn="true"')
    expect(html).toContain('>Turn<')

    // Renders all 10 of Mira's cards with HandCardFaceArt SVG
    expect(html.match(/role="listitem"/g)?.length).toBe(10)
    expect(html).toContain('viewBox="0 0 100 140"')
  })

  it('renders optional Locate message notice when passed', () => {
    const html = renderToStaticMarkup(
      <SpectatorHands room={makeRoom()} message="Showing 3 cards from Mira’s play" />,
    )
    expect(html).toContain('role="status"')
    expect(html).toContain('Showing 3 cards from Mira’s play')
  })

  it('returns empty markup when spectatorHands is absent or empty', () => {
    const noSpec = makeRoom({ game: { spectatorHands: undefined } })
    expect(renderToStaticMarkup(<SpectatorHands room={noSpec} />)).toBe('')

    const emptySpec = makeRoom({ game: { spectatorHands: {} } })
    expect(renderToStaticMarkup(<SpectatorHands room={emptySpec} />)).toBe('')
  })

  it('handles 8 seats (7 remaining tabs) cleanly without throwing', () => {
    const colorValues = Object.values(playerColors)
    const avatars = ['fox', 'bear', 'owl', 'frog', 'cat', 'bunny', 'duck', 'penguin'] as const
    const players = Array.from({ length: 8 }, (_, i) => ({
      id: `p${i}`,
      name: `Player ${i}`,
      avatar: avatars[i]!,
      color: colorValues[i % colorValues.length]!,
      connected: true,
      count: i === 0 ? 0 : 12,
      rank: i === 0 ? 1 : null,
    }))
    const spectatorHands: Record<string, number[]> = {}
    for (let i = 1; i < 8; i++) {
      spectatorHands[`p${i}`] = Array.from({ length: 12 }, (_, c) => i * 12 + c)
    }
    const room = makeRoom({
      me: 'p0',
      players,
      game: { active: 'p3', spectatorHands },
    })
    const html = renderToStaticMarkup(<SpectatorHands room={room} />)
    expect(html.match(/role="tab"/g)?.length).toBe(7)
    expect(html).toContain('Player 3’s hand')
    expect(html.match(/role="listitem"/g)?.length).toBe(12)
  })
})
