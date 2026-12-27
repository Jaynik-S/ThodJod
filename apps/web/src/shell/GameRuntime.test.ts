import { expect, it } from 'vitest'
import { formatRuntime } from './GameRuntime'

it('shows elapsed whole seconds, adding hours without wrapping at midnight', () => {
  expect(formatRuntime(-50)).toBe('00:00')
  expect(formatRuntime(65005)).toBe('01:05')
  expect(formatRuntime(3599999)).toBe('59:59')
  expect(formatRuntime(3600000)).toBe('01:00:00')
  expect(formatRuntime(90061000)).toBe('25:01:01')
})
