import type { RoomView } from '@thodjod/shared'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { HandSpotlight } from './HandSpotlight'
import { TurnRail } from './TurnRail'

function makeRoom(
  overrides?: Omit<Partial<RoomView>, 'game'> & {
    game?: Partial<NonNullable<RoomView['game']>> | null
  },
): RoomView {
  const baseGame: NonNullable<RoomView['game']> = {
    board: [],
    hand: [0, 1, 2],
    active: 'p1',
    turn: 2,
    canUndo: false,
    dirty: false,
    valid: true,
    pileCount: 30,
    deadline: null,
    skipAt: null,
  }
  return {
    code: 'TEST1',
    version: 1,
    now: 10_000,
    me: 'p1',
    host: 'p1',
    locked: false,
    handSize: 16,
    timer: { seconds: 45, mode: 'off' },
    players: [
      {
        id: 'p1',
        name: 'Alex Morgan',
        avatar: 'bear',
        color: '#efc68e',
        connected: true,
        count: 3,
        rank: null,
      },
      {
        id: 'p2',
        name: 'Maya Chen',
        avatar: 'fox',
        color: '#eab2a2',
        connected: true,
        count: 5,
        rank: null,
      },
    ],
    history: [],
    ...overrides,
    game: overrides?.game === null ? null : { ...baseGame, ...overrides?.game },
  }
}

const noop = () => {}

describe('TurnRail own-turn banner removal & HandSpotlight heading semantics', () => {
  it('omits the top Your turn heading on own turn while keeping Draw/Undo/Reset controls', () => {
    const html = renderToStaticMarkup(
      <TurnRail
        room={makeRoom()}
        send={vi.fn()}
        pending={false}
        clockOffset={0}
        canDraw={true}
        canReset={false}
        canUndo={false}
        onDraw={noop}
        onReset={noop}
        onUndo={noop}
      />,
    )

    expect(html).not.toContain('Your turn')
    expect(html).not.toContain('<h2')
    expect(html).toContain('Draw 1')
    expect(html).toContain('30 left')
    expect(html).toContain('Undo')
    expect(html).toContain('Reset turn')
    expect(html).toContain('role="status"')
  })

  it('keeps functional countdown, host skip, and offline skip controls in TurnRail on own turn', () => {
    const now = Date.now()
    const html = renderToStaticMarkup(
      <TurnRail
        room={makeRoom({
          timer: { seconds: 10, mode: 'grace' },
          game: {
            active: 'p1',
            deadline: now - 2000,
            skipAt: now + 15_000,
          },
        })}
        send={vi.fn()}
        pending={false}
        clockOffset={0}
        canDraw={true}
        canReset={false}
        canUndo={false}
        onDraw={noop}
        onReset={noop}
        onUndo={noop}
      />,
    )

    expect(html).not.toContain('Your turn')
    expect(html).not.toContain('<h2')
    expect(html).toContain('role="timer"')
    expect(html).toContain('Skip turn')
    expect(html).toContain('Turn time expired. Host can skip turn.')
  })

  it('preserves the full turn plaque for other players and game over', () => {
    const otherHtml = renderToStaticMarkup(
      <TurnRail
        room={makeRoom({ game: { active: 'p2' } })}
        send={vi.fn()}
        pending={false}
        clockOffset={0}
        canDraw={false}
        canReset={false}
        canUndo={false}
        onDraw={noop}
        onReset={noop}
        onUndo={noop}
      />,
    )
    expect(otherHtml).toContain('<h2')
    expect(otherHtml).toContain('Maya Chen’s turn')

    const overHtml = renderToStaticMarkup(
      <TurnRail
        room={makeRoom({ game: { active: null } })}
        send={vi.fn()}
        pending={false}
        clockOffset={0}
        canDraw={false}
        canReset={false}
        canUndo={false}
        onDraw={noop}
        onReset={noop}
        onUndo={noop}
      />,
    )
    expect(overHtml).toContain('<h2')
    expect(overHtml).toContain('Game over')
  })

  it('renders exactly one accessible Your turn heading across spotlight and settled phases', () => {
    expect(renderToStaticMarkup(<HandSpotlight phase="off" />)).toBe('')

    const spotlightHtml = renderToStaticMarkup(<HandSpotlight phase="spotlight" />)
    expect(spotlightHtml.match(/<h2\b/g)?.length).toBe(1)
    expect(spotlightHtml).toContain('data-phase="spotlight"')
    expect(spotlightHtml).toContain('Your turn')

    const settledHtml = renderToStaticMarkup(<HandSpotlight phase="settled" />)
    expect(settledHtml.match(/<h2\b/g)?.length).toBe(1)
    expect(settledHtml).toContain('data-phase="settled"')
    expect(settledHtml).toContain('Your turn')
  })
})
