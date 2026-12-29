import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SoundToggle } from '../shell/SoundToggle'
import { setSoundMuted } from './audio'

describe('SoundToggle', () => {
  it('reflects unmuted and muted states with accessible labels', () => {
    setSoundMuted(false)
    const unmutedHtml = renderToStaticMarkup(<SoundToggle />)
    expect(unmutedHtml).toContain('aria-label="Mute sound"')
    expect(unmutedHtml).toContain('aria-pressed="false"')

    setSoundMuted(true)
    const mutedHtml = renderToStaticMarkup(<SoundToggle />)
    expect(mutedHtml).toContain('aria-label="Unmute sound"')
    expect(mutedHtml).toContain('aria-pressed="true"')

    setSoundMuted(false)
  })
})
