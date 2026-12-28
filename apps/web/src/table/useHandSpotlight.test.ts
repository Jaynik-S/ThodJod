import { expect, it } from 'vitest'
import { remainingSpotlightMs, computeWaveDelayMs } from './useHandSpotlight'

it('uses the original turn start across updates, reconnects and tab changes', () => {
  expect(remainingSpotlightMs(10000, 10000)).toBe(5000)
  expect(remainingSpotlightMs(10000, 12250)).toBe(2750)
  expect(remainingSpotlightMs(10000, 14999)).toBe(1)
  expect(remainingSpotlightMs(10000, 15000)).toBe(0)
  expect(remainingSpotlightMs(10000, 90000)).toBe(0)
  expect(remainingSpotlightMs(90000, 89990)).toBe(5000)
})

it('keeps the wave stagger short even with a large hand', () => {
  expect(computeWaveDelayMs(0, 1)).toBe(0)
  expect(computeWaveDelayMs(1, 12)).toBe(45)
  expect(computeWaveDelayMs(99, 100)).toBe(580)
})
