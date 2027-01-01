import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_THEME_ID,
  THEME_STORAGE_KEY,
  THEMES,
  applyTheme,
  isThemeId,
  readSavedTheme,
  resolveThemeId,
  saveTheme,
} from './themes'

const DARK_THEME_IDS = ['blue-hour', 'fig', 'redwood', 'juniper', 'nocturne', 'graphite'] as const
const REQUIRED_THEME_TOKENS = [
  '--cream',
  '--hand-bg',
  '--ink',
  '--accent',
  '--paper',
  '--red',
  '--gold',
  '--brand-gold',
  '--header-bg',
  '--table-bg',
  '--surface-control',
  '--surface-canvas',
  '--surface-canvas-deep',
  '--table-light',
  '--table-edge',
] as const

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      data.set(key, value)
    }),
  }
}

describe('themes', () => {
  it('keeps Sandalwood as default with Peony beside Rosewater across all 18 palettes', () => {
    expect(DEFAULT_THEME_ID).toBe('sandalwood')
    expect(THEMES.map((theme) => theme.id)).toEqual([
      'sandalwood',
      'honeycomb',
      'sea-glass',
      'olive-grove',
      'rosewater',
      'peony',
      'blue-hour',
      'fig',
      'flax',
      'limoncello',
      'celadon',
      'iris',
      'persimmon',
      'fjord',
      'redwood',
      'juniper',
      'nocturne',
      'graphite',
    ])
    expect(THEMES[0].id).toBe(DEFAULT_THEME_ID)
    expect(new Set(THEMES.map((theme) => theme.id)).size).toBe(18)
  })

  it('defines all required CSS tokens and dark overrides in global.css', () => {
    const css = readFileSync(new URL('./global.css', import.meta.url), 'utf8')
    for (const theme of THEMES) {
      const selector = `[data-theme='${theme.id}'] {`
      const start = css.indexOf(selector)
      expect(start, `missing selector for ${theme.id}`).toBeGreaterThanOrEqual(0)
      const end = css.indexOf('}', start)
      const block = css.slice(start, end)
      for (const token of REQUIRED_THEME_TOKENS) {
        expect(block, `missing ${token} for ${theme.id}`).toContain(`${token}:`)
      }
    }

    const darkOverrideStart = css.lastIndexOf("[data-theme='blue-hour'],")
    expect(darkOverrideStart).toBeGreaterThanOrEqual(0)
    const darkOverrideHeader = css.slice(darkOverrideStart, css.indexOf('{', darkOverrideStart))
    for (const id of DARK_THEME_IDS) {
      expect(darkOverrideHeader, `missing dark override selector for ${id}`).toContain(
        `[data-theme='${id}']`,
      )
    }
    const darkOverrideBlock = css.slice(darkOverrideStart, css.indexOf('}', darkOverrideStart))
    for (const token of [
      '--table-ink',
      '--table-chip-bg',
      '--table-chip-hover',
      '--table-chip-border',
      '--hand-ink',
      '--hand-accent',
      '--hand-accent-ink',
    ]) {
      expect(darkOverrideBlock).toContain(`${token}:`)
    }
  })

  it('validates theme IDs strictly and falls back to Sandalwood', () => {
    for (const theme of THEMES) {
      expect(isThemeId(theme.id)).toBe(true)
      expect(resolveThemeId(theme.id)).toBe(theme.id)
    }
    for (const bad of [
      null,
      undefined,
      '',
      'unknown',
      'Honeycomb',
      'Flax',
      'toString',
      '__proto__',
      42,
    ]) {
      expect(isThemeId(bad)).toBe(false)
      expect(resolveThemeId(bad)).toBe('sandalwood')
    }
  })

  it('reads saved themes safely and falls back on missing, invalid, or blocked storage', () => {
    expect(readSavedTheme(null)).toBe('sandalwood')
    expect(readSavedTheme(memoryStorage())).toBe('sandalwood')
    expect(readSavedTheme(memoryStorage({ [THEME_STORAGE_KEY]: 'peony' }))).toBe('peony')
    expect(readSavedTheme(memoryStorage({ [THEME_STORAGE_KEY]: 'fig' }))).toBe('fig')
    expect(readSavedTheme(memoryStorage({ [THEME_STORAGE_KEY]: 'blue-hour' }))).toBe('blue-hour')
    expect(readSavedTheme(memoryStorage({ [THEME_STORAGE_KEY]: 'flax' }))).toBe('flax')
    expect(readSavedTheme(memoryStorage({ [THEME_STORAGE_KEY]: 'graphite' }))).toBe('graphite')
    expect(readSavedTheme(memoryStorage({ [THEME_STORAGE_KEY]: 'not-a-theme' }))).toBe('sandalwood')
    expect(
      readSavedTheme({
        getItem() {
          throw new Error('Storage blocked')
        },
      }),
    ).toBe('sandalwood')
  })

  it('persists valid themes and swallows storage errors cleanly', () => {
    const storage = memoryStorage()
    expect(saveTheme('sea-glass', storage)).toBe(true)
    expect(storage.setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, 'sea-glass')
    expect(readSavedTheme(storage)).toBe('sea-glass')

    expect(saveTheme('nocturne', storage)).toBe(true)
    expect(storage.setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, 'nocturne')
    expect(readSavedTheme(storage)).toBe('nocturne')

    expect(saveTheme('bad' as never, storage)).toBe(false)
    expect(saveTheme('honeycomb', null)).toBe(false)
    expect(
      saveTheme('olive-grove', {
        setItem() {
          throw new Error('QuotaExceededError')
        },
      }),
    ).toBe(false)
  })

  it('applies valid theme IDs to the document root dataset with fallback', () => {
    const root = { dataset: {} as DOMStringMap }
    expect(applyTheme('rosewater', root)).toBe('rosewater')
    expect(root.dataset.theme).toBe('rosewater')

    expect(applyTheme('peony', root)).toBe('peony')
    expect(root.dataset.theme).toBe('peony')

    expect(applyTheme('juniper', root)).toBe('juniper')
    expect(root.dataset.theme).toBe('juniper')

    expect(applyTheme('invalid-value', root)).toBe('sandalwood')
    expect(root.dataset.theme).toBe('sandalwood')

    expect(applyTheme('fig', null)).toBe('fig')
  })
})
