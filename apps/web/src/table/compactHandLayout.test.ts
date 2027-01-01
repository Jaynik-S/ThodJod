import { describe, expect, it } from 'vitest'
import { computeCompactHandLayout, type CompactHandDisplay } from './compactHandLayout'
import { computeHandReorderIndex } from './model'

const DISPLAYS: readonly CompactHandDisplay[] = ['sidecar', 'island', 'index', 'fan']

describe('computeCompactHandLayout', () => {
  it('matches approved desktop 1440x900 proportions for a 13-card hand', () => {
    const sidecar = computeCompactHandLayout('sidecar', 13, 1440, 122)
    expect(sidecar.cardWidth).toBe(66)
    expect(sidecar.cardHeight).toBe(92)
    expect(sidecar.step).toBe(84)
    expect(sidecar.scrollable).toBe(false)
    expect(sidecar.gutterLeft).toBe(144)
    expect(sidecar.gutterRight).toBe(144)

    const island = computeCompactHandLayout('island', 13, 1440, 120)
    expect(island.cardWidth).toBe(60)
    expect(island.cardHeight).toBe(84)
    expect(island.step).toBe(83)
    expect(island.scrollable).toBe(false)
    expect(island.gutterLeft).toBe(177)
    expect(island.gutterRight).toBe(177)

    const index = computeCompactHandLayout('index', 13, 1440, 84)
    expect(index.cardWidth).toBe(79)
    expect(index.cardHeight).toBe(54)
    expect(index.step).toBe(88)
    expect(index.scrollable).toBe(false)
    expect(index.gutterLeft).toBe(132)
    expect(index.gutterRight).toBe(132)

    const fan = computeCompactHandLayout('fan', 13, 1440, 132)
    expect(fan.cardWidth).toBe(72)
    expect(fan.cardHeight).toBe(101)
    expect(fan.step).toBe(79)
    expect(fan.scrollable).toBe(false)
    expect(fan.cardPoses[6]!.angleDeg).toBe(0)
    expect(fan.cardPoses[6]!.bottom).toBe(28)
    expect(fan.cardPoses[0]!.angleDeg).toBeCloseTo(-6.84, 2)
    expect(fan.cardPoses[12]!.angleDeg).toBeCloseTo(6.84, 2)
    expect(fan.cardPoses[0]!.bottom).toBe(9)
    expect(fan.cardPoses[12]!.bottom).toBe(9)
  })

  it('centers a single card cleanly and supports empty hands', () => {
    for (const display of DISPLAYS) {
      const empty = computeCompactHandLayout(display, 0, 1440, 122)
      expect(empty.cardPoses).toEqual([])
      expect(empty.scrollable).toBe(false)

      const single = computeCompactHandLayout(display, 1, 1280, 122)
      expect(single.cardPoses).toHaveLength(1)
      expect(single.scrollable).toBe(false)
      expect(single.cardPoses[0]!.angleDeg).toBe(0)
      const stageWidth = 1280 - single.gutterLeft - single.gutterRight
      expect(single.cardPoses[0]!.left + single.cardWidth / 2).toBeCloseTo(stageWidth / 2, 1)
    }
  })

  it('keeps cards readable and enables horizontal scrolling for 30+ cards and narrow phones', () => {
    for (const display of DISPLAYS) {
      const huge = computeCompactHandLayout(display, 32, 1440, 122)
      expect(huge.cardPoses).toHaveLength(32)
      expect(huge.step).toBeGreaterThanOrEqual(display === 'index' ? 36 : 24)
      expect(huge.startX).toBeGreaterThanOrEqual(0)

      const phone = computeCompactHandLayout(display, 16, 390, display === 'index' ? 76 : 108)
      expect(phone.isPhone).toBe(true)
      expect(phone.scrollable).toBe(true)
      expect(phone.startX).toBeGreaterThanOrEqual(6)
      expect(phone.contentWidth).toBeGreaterThan(390 - phone.gutterLeft - phone.gutterRight)
      expect(phone.step).toBeGreaterThanOrEqual(display === 'index' ? 36 : 24)

      // Reserve side space only for the compact sort trigger on phone
      if (display === 'index') {
        expect(phone.gutterLeft).toBeGreaterThan(phone.gutterRight)
      } else {
        expect(phone.gutterRight).toBeGreaterThan(phone.gutterLeft)
      }
    }
  })

  it('keeps Index suits visible and leaves vertical space for selected cards when scrolling', () => {
    for (const display of DISPLAYS) {
      const height = { sidecar: 106, island: 110, index: 76, fan: 112 }[display]
      const layout = computeCompactHandLayout(display, 30, 320, height)
      if (display === 'index') expect(layout.step).toBeGreaterThan(layout.cardWidth)
      const stageHeight = display === 'island' ? height - 9 : height
      for (const pose of layout.cardPoses) {
        expect(pose.bottom + layout.cardHeight + 18).toBeLessThanOrEqual(stageHeight)
      }
    }
  })

  it('clamps fan arch tilt symmetrically even with 30+ cards', () => {
    const fan32 = computeCompactHandLayout('fan', 32, 1440, 132)
    expect(fan32.cardPoses[0]!.angleDeg).toBe(-7.5)
    expect(fan32.cardPoses[31]!.angleDeg).toBe(7.5)
    expect(fan32.cardPoses[0]!.bottom).toBe(fan32.cardPoses[31]!.bottom)
    expect(fan32.cardPoses[15]!.bottom).toBeGreaterThan(fan32.cardPoses[0]!.bottom)
  })

  it('scales card heights down cleanly in short landscape rails and preserves reorder indices', () => {
    const shortSidecar = computeCompactHandLayout('sidecar', 13, 844, 98)
    expect(shortSidecar.cardHeight).toBeLessThanOrEqual(77)
    expect(shortSidecar.cardHeight + shortSidecar.cardPoses[0]!.bottom).toBeLessThanOrEqual(98)

    const shortIndex = computeCompactHandLayout('index', 13, 844, 70)
    expect(shortIndex.cardHeight).toBeLessThanOrEqual(54)
    expect(shortIndex.cardHeight + shortIndex.cardPoses[0]!.bottom).toBeLessThanOrEqual(70)

    const layout = computeCompactHandLayout('sidecar', 13, 1440, 122)
    expect(computeHandReorderIndex(layout.startX + layout.cardWidth / 2, 13, layout)).toBe(0)
    expect(
      computeHandReorderIndex(layout.startX + 6 * layout.step + layout.cardWidth / 2, 13, layout),
    ).toBe(6)
    expect(
      computeHandReorderIndex(layout.startX + 12 * layout.step + layout.cardWidth / 2, 13, layout),
    ).toBe(12)
  })
})
