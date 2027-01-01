import { afterEach, expect, it, vi } from 'vitest'
import { HAND_DISPLAYS, readHandDisplay, saveHandDisplay } from './handDisplays'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('keeps Classic as the fallback and remembers each layout separately from the theme', () => {
  const storage = new Map([['thodjod.theme', 'fig']])
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  })
  expect(readHandDisplay()).toBe('classic')
  storage.set('thodjod.handDisplay', 'unknown')
  expect(readHandDisplay()).toBe('classic')
  for (const { id } of HAND_DISPLAYS) {
    saveHandDisplay(id)
    expect(readHandDisplay()).toBe(id)
  }
  expect(storage.get('thodjod.theme')).toBe('fig')
})

it('tolerates a browser blocking local storage', () => {
  const blocked = () => {
    throw new Error('Storage blocked')
  }
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
  expect(readHandDisplay()).toBe('classic')
  expect(() => saveHandDisplay('fan')).not.toThrow()
})
