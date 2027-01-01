import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { RoomView } from '@thodjod/shared'
import rootPkg from '../../../../package.json'
import { HowToPlayDialog, MenuDrawer } from './Dialogs'
import { LobbyView } from './LobbyView'

function makeRoom(inGame: boolean): RoomView {
  return {
    code: 'TABLE1',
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
        name: 'Alex',
        avatar: 'bear',
        color: '#efc68e',
        connected: true,
        count: inGame ? 16 : 0,
        rank: null,
      },
      {
        id: 'p2',
        name: 'Maya',
        avatar: 'fox',
        color: '#efc68e',
        connected: true,
        count: inGame ? 16 : 0,
        rank: null,
      },
    ],
    game: inGame
      ? {
          board: [],
          hand: [0, 1, 2],
          active: 'p1',
          turn: 1,
          canUndo: false,
          dirty: false,
          valid: true,
          pileCount: 100,
          deadline: null,
          skipAt: null,
        }
      : null,
    history: [],
  }
}

describe('HowToPlayDialog', () => {
  it('renders the scannable guide with inline card chips and current rules', () => {
    const html = renderToStaticMarkup(createElement(HowToPlayDialog, { onClose: () => {} }))

    expect(html).toContain('How to play')
    expect(html).toContain('2–8 players')
    expect(html).toContain('3 decks (156 cards)')
    expect(html).toContain('16 cards each · host picks 3–30')

    // Inline card chip examples
    expect(html).toContain('7♠')
    expect(html).toContain('7♥')
    expect(html).toContain('Q♥')
    expect(html).toContain('K♦ A♦ 2♦')

    // Current turn options and features
    expect(html).toContain('Add 1 card')
    expect(html).toContain('Play a new set')
    expect(html).toContain('Draw 1 card')
    expect(html).toContain('Shift+drag')
    expect(html).toContain('Locate')
    expect(html).toContain('Replay')
    expect(html).toContain('3 resets')
    expect(html).toContain('Miss Review')
  })
})

describe('App version display', () => {
  const expected = `v${rootPkg.version}`

  it('shows the root package version in LobbyView', () => {
    const html = renderToStaticMarkup(
      createElement(LobbyView, {
        room: makeRoom(false),
        isHost: true,
        send: () => {},
        pending: false,
        connected: true,
        error: null,
        dismiss: () => {},
        onOpenHistory: () => {},
        onOpenMenu: () => {},
        onOpenRules: () => {},
      }),
    )
    expect(html).toContain(`aria-label="Version ${expected}"`)
    expect(html).toContain(`>${expected}<`)
  })

  it('shows the version at the bottom of in-game host and guest menus, not in lobby menu', () => {
    const hostGameHtml = renderToStaticMarkup(
      createElement(MenuDrawer, {
        room: makeRoom(true),
        isHost: true,
        send: () => {},
        pending: false,
        connected: true,
        onClose: () => {},
        onOpenRules: () => {},
      }),
    )
    expect(hostGameHtml).toContain(`aria-label="Version ${expected}"`)
    expect(hostGameHtml).toContain(`>${expected}<`)

    const guestGameHtml = renderToStaticMarkup(
      createElement(MenuDrawer, {
        room: makeRoom(true),
        isHost: false,
        send: () => {},
        pending: false,
        connected: true,
        onClose: () => {},
        onOpenRules: () => {},
      }),
    )
    expect(guestGameHtml).toContain(`aria-label="Version ${expected}"`)
    expect(guestGameHtml).toContain(`>${expected}<`)

    const lobbyMenuHtml = renderToStaticMarkup(
      createElement(MenuDrawer, {
        room: makeRoom(false),
        isHost: true,
        send: () => {},
        pending: false,
        connected: true,
        onClose: () => {},
        onOpenRules: () => {},
      }),
    )
    expect(lobbyMenuHtml).not.toContain(`aria-label="Version ${expected}"`)
  })
})
