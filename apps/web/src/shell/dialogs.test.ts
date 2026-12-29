import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { HowToPlayDialog } from './Dialogs'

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
    expect(html).toContain('Right-click-drag')
    expect(html).toContain('Locate')
    expect(html).toContain('Replay')
    expect(html).toContain('3 resets')
    expect(html).toContain('Miss Review')
  })
})
