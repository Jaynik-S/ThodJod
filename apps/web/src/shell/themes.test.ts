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
  it('keeps Sandalwood as default alongside the six approved palettes', () => {
    expect(DEFAULT_THEME_ID).toBe('sandalwood')
    expect(THEMES.map((theme) => theme.id)).toEqual([
      'sandalwood',
      'honeycomb',
      'sea-glass',
      'olive-grove',
      'rosewater',
      'blue-hour',
      'fig',
    ])
    expect(THEMES[0].id).toBe(DEFAULT_THEME_ID)
  })

  it('validates theme IDs strictly and falls back to Sandalwood', () => {
    for (const theme of THEMES) {
      expect(isThemeId(theme.id)).toBe(true)
      expect(resolveThemeId(theme.id)).toBe(theme.id)
    }
    for (const bad of [null, undefined, '', 'unknown', 'Honeycomb', 'toString', '__proto__', 42]) {
      expect(isThemeId(bad)).toBe(false)
      expect(resolveThemeId(bad)).toBe('sandalwood')
    }
  })

  it('reads saved themes safely and falls back on missing, invalid, or blocked storage', () => {
    expect(readSavedTheme(null)).toBe('sandalwood')
    expect(readSavedTheme(memoryStorage())).toBe('sandalwood')
    expect(readSavedTheme(memoryStorage({ [THEME_STORAGE_KEY]: 'fig' }))).toBe('fig')
    expect(readSavedTheme(memoryStorage({ [THEME_STORAGE_KEY]: 'blue-hour' }))).toBe('blue-hour')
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

    expect(applyTheme('invalid-value', root)).toBe('sandalwood')
    expect(root.dataset.theme).toBe('sandalwood')

    expect(applyTheme('fig', null)).toBe('fig')
  })
})
