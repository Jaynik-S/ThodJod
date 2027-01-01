import { describe, expect, it, vi } from 'vitest'
import {
  GRACE_PULSE_MS,
  SAMPLE_RATE,
  SOUND_CUES,
  SOUND_MUTED_STORAGE_KEY,
  readSavedMuted,
  renderScoreSamples,
  saveMuted,
  type SoundId,
} from './audio'

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      data.set(key, value)
    }),
  }
}

describe('sound synthesis engine', () => {
  it('defines all 12 locked-in game cues with the approved grace pulse period', () => {
    expect(Object.keys(SOUND_CUES).sort()).toEqual([
      'draw',
      'end',
      'extend',
      'finish',
      'grace',
      'invalid',
      'low',
      'move',
      'pick',
      'single',
      'trio',
      'turn',
    ])
    expect(GRACE_PULSE_MS).toBe(850)
  })

  it('renders every cue cleanly with soft onset, bounded loudness, and zero-crossing tail', () => {
    const window100ms = Math.round((SAMPLE_RATE * 100) / 1000)

    for (const [id, cue] of Object.entries(SOUND_CUES) as [
      SoundId,
      (typeof SOUND_CUES)[SoundId],
    ][]) {
      // Airport chimes have a shorter mallet attack and a louder reference level.
      const chime = id === 'low' || id === 'grace'
      const onset = Math.round((SAMPLE_RATE * (chime ? 3 : 15)) / 1000)
      const pcm = renderScoreSamples(cue.score)
      expect(pcm.length, `${id} length`).toBeGreaterThan(onset)

      let peak = 0
      let onsetPeak = 0
      let rollingSum = 0
      let maxRollingSum = 0
      let nonFinite = 0

      for (let i = 0; i < pcm.length; i++) {
        const sample = pcm[i]!
        if (!Number.isFinite(sample)) nonFinite++
        const abs = Math.abs(sample)
        if (abs > peak) peak = abs
        if (i < onset && abs > onsetPeak) onsetPeak = abs

        rollingSum += sample * sample - (i >= window100ms ? pcm[i - window100ms]! ** 2 : 0)
        if (rollingSum > maxRollingSum) maxRollingSum = rollingSum
      }

      const maxRms = Math.sqrt(maxRollingSum / window100ms)
      expect(nonFinite, `${id} finite samples`).toBe(0)
      expect(peak, `${id} non-silent`).toBeGreaterThan(0.005)
      expect(peak, `${id} peak headroom`).toBeLessThanOrEqual(0.035)
      expect(onsetPeak / peak, `${id} soft onset`).toBeLessThan(0.15)
      expect(maxRms, `${id} bounded 100ms RMS`).toBeLessThanOrEqual(chime ? 0.01501 : 0.00881)
      expect(Math.abs(pcm[pcm.length - 1]!), `${id} clean tail`).toBeLessThanOrEqual(0.001)
    }
  })

  it('fits Terminal glass and both Gate notes inside their timer intervals', () => {
    const { low, grace } = SOUND_CUES
    expect(low.score.tones.map((t) => [t.delay, t.hz])).toEqual([[0, 523.25]])
    expect(grace.score.tones.map((t) => [t.delay, t.hz])).toEqual([
      [0, 392],
      [195, 293.66],
    ])
    expect(renderScoreSamples(low.score).length).toBeLessThan(SAMPLE_RATE)
    expect(renderScoreSamples(grace.score).length).toBeLessThan(
      (SAMPLE_RATE * GRACE_PULSE_MS) / 1000,
    )
  })

  it('persists mute preference safely across missing or failing storage', () => {
    expect(readSavedMuted(null)).toBe(false)
    expect(readSavedMuted(memoryStorage())).toBe(false)
    expect(readSavedMuted(memoryStorage({ [SOUND_MUTED_STORAGE_KEY]: '1' }))).toBe(true)
    expect(readSavedMuted(memoryStorage({ [SOUND_MUTED_STORAGE_KEY]: '0' }))).toBe(false)
    expect(readSavedMuted(memoryStorage({ [SOUND_MUTED_STORAGE_KEY]: 'yes' }))).toBe(false)
    expect(
      readSavedMuted({
        getItem() {
          throw new Error('Blocked')
        },
      }),
    ).toBe(false)

    const storage = memoryStorage()
    expect(saveMuted(true, storage)).toBe(true)
    expect(storage.setItem).toHaveBeenCalledWith(SOUND_MUTED_STORAGE_KEY, '1')
    expect(readSavedMuted(storage)).toBe(true)

    expect(saveMuted(false, storage)).toBe(true)
    expect(storage.setItem).toHaveBeenCalledWith(SOUND_MUTED_STORAGE_KEY, '0')
    expect(readSavedMuted(storage)).toBe(false)

    expect(saveMuted(true, null)).toBe(false)
    expect(
      saveMuted(true, {
        setItem() {
          throw new Error('QuotaExceeded')
        },
      }),
    ).toBe(false)
  })
})
