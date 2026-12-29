import { expect, it } from 'vitest'
import { formatPlayerTime, formatRuntime } from './GameRuntime'

it('shows elapsed whole seconds, adding hours without wrapping at midnight', () => {
  expect(formatRuntime(-50)).toBe('00:00')
  expect(formatRuntime(65005)).toBe('01:05')
  expect(formatRuntime(3599999)).toBe('59:59')
  expect(formatRuntime(3600000)).toBe('01:00:00')
  expect(formatRuntime(90061000)).toBe('25:01:01')
})

it('keeps cumulative player time in minutes and seconds across hour boundaries', () => {
  expect(formatPlayerTime(999)).toBe('00:00')
  expect(formatPlayerTime(65000)).toBe('01:05')
  expect(formatPlayerTime(3600000)).toBe('60:00')
  expect(formatPlayerTime(6001000)).toBe('100:01')
})
