// Offline synthesis at a fixed 32 kHz rate keeps the filter response consistent across devices.
export const SAMPLE_RATE = 32000
export const DEFAULT_VOLUME = 0.75
export const GRACE_PULSE_MS = 850
export const SOUND_MUTED_STORAGE_KEY = 'thodjod.sound.muted'

type MaterialName = 'paper' | 'felt' | 'cork' | 'wood' | 'key' | 'silk' | 'reed'

type MaterialSpec = {
  readonly bands?: readonly (readonly [ratio: number, q: number, weight: number])[]
  readonly modes?: readonly (readonly [ratio: number, weight: number, damping: number])[]
  readonly grain?: number
}

// Layer tuple: [delayMs, attackMs, releaseMs, material, hz, weight?, endPitchRatio?]
export type Stroke = readonly [
  delay: number,
  attack: number,
  release: number,
  material: MaterialName,
  hz: number,
  amount?: number,
  bend?: number,
]

type ChimeTone = {
  delay: number
  hz: number
  attack: number
  duration: number
  tauMs: number
  weight: number
  partials: readonly (readonly [ratio: number, weight: number, damping: number])[]
  bodyNoise?: { hz: number; q: number; weight: number; attack: number; release: number }
}

type Chime = { tones: readonly ChimeTone[]; lpfHz: number }

export type SoundCue = {
  readonly level: number
  readonly score: readonly Stroke[] | Chime
}

export const SOUND_CUES = {
  // Cards
  pick: {
    // Round 4 Option 3 — Silk accent
    level: 0.62,
    score: [[0, 63, 111, 'silk', 352, 1, 1.075]],
  },
  move: {
    // Final Two Option 3 — Soft fingertip
    level: 0.27,
    score: [
      [0, 60, 106, 'cork', 283, 0.69],
      [18, 64, 127, 'key', 196, 0.42],
    ],
  },
  draw: {
    // Round 4 Option 3 — Lift and tuck
    level: 0.79,
    score: [
      [0, 62, 118, 'key', 247, 0.68],
      [115, 99, 202, 'silk', 315, 0.77, 1.055],
      [102, 110, 151, 'paper', 811, 0.42],
    ],
  },
  single: {
    // Round 4 Option 3 — Warm imprint
    level: 0.87,
    score: [
      [0, 84, 260, 'key', 330],
      [19, 103, 223, 'silk', 165, 0.73],
      [0, 66, 103, 'cork', 359, 0.41],
    ],
  },
  trio: {
    // Round 4 Option 3 — Folded harmony
    level: 0.91,
    score: [
      [0, 70, 233, 'key', 220, 0.76],
      [113, 76, 249, 'key', 277, 0.76],
      [223, 85, 331, 'key', 330],
      [231, 108, 292, 'silk', 165, 0.42],
    ],
  },
  invalid: {
    // Round 4 Option 3 — Gentle dip
    level: 0.48,
    score: [
      [0, 85, 217, 'reed', 208, 1, 0.82],
      [22, 71, 113, 'felt', 264, 0.4],
    ],
  },

  // Turns & timers
  turn: {
    // Round 4 Option 1 — Open fifth
    level: 0.92,
    score: [
      [0, 107, 381, 'key', 196, 0.84],
      [171, 121, 411, 'key', 294],
      [197, 154, 331, 'felt', 380, 0.19],
    ],
  },
  low: {
    // Terminal glass ting
    level: 0.9,
    score: {
      lpfHz: 1680,
      tones: [
        {
          delay: 0,
          hz: 523.25,
          attack: 22,
          duration: 640,
          tauMs: 210,
          weight: 1.0,
          partials: [
            [1, 1.0, 1.0],
            [2.0, 0.2, 2.3],
            [2.98, 0.06, 4.2],
          ],

          bodyNoise: { hz: 980, q: 2.2, weight: 0.025, attack: 16, release: 52 },
        },
      ],
    },
  },
  grace: {
    // Gate pair
    level: 0.98,
    score: {
      lpfHz: 1480,
      tones: [
        {
          delay: 0,
          hz: 392.0,
          attack: 24,
          duration: 480,
          tauMs: 175,
          weight: 0.92,
          partials: [
            [1, 1.0, 1.0],
            [2.0, 0.24, 2.2],
            [2.76, 0.05, 3.8],
          ],

          bodyNoise: { hz: 680, q: 2.0, weight: 0.024, attack: 18, release: 55 },
        },
        {
          delay: 195,
          hz: 293.66,
          attack: 28,
          duration: 510,
          tauMs: 205,
          weight: 1.0,
          partials: [
            [1, 1.0, 1.0],
            [2.0, 0.26, 1.9],
            [3.0, 0.06, 3.4],
          ],
        },
      ],
    },
  },
  extend: {
    // Round 4 Option 3 — Smooth renewal
    level: 0.83,
    score: [
      [0, 143, 357, 'silk', 196, 0.79, 1.125],
      [152, 126, 318, 'reed', 294, 0.65],
      [238, 148, 328, 'silk', 392, 0.36],
    ],
  },

  // Game moments
  finish: {
    // Round 4 Option 2 — Amber glow
    level: 0.94,
    score: [
      [0, 148, 623, 'key', 247, 0.89],
      [43, 162, 551, 'key', 311, 0.63],
      [98, 137, 532, 'silk', 370, 0.47],
    ],
  },
  end: {
    // Round 4 Option 2 — Evening cadence
    level: 1,
    score: [
      [0, 164, 513, 'key', 262, 0.6],
      [0, 172, 532, 'key', 330, 0.58],
      [356, 170, 727, 'key', 196, 0.87],
      [381, 193, 678, 'key', 247, 0.53],
      [396, 212, 650, 'silk', 294, 0.35],
    ],
  },
} as const satisfies Record<string, SoundCue>

export type SoundId = keyof typeof SOUND_CUES

const MATERIALS: Record<MaterialName, MaterialSpec> = {
  paper: {
    bands: [
      [0.56, 2, 0.45],
      [1, 3, 1],
      [1.57, 2, 0.68],
    ],
    grain: 48,
  },
  felt: {
    bands: [
      [0.78, 1, 0.75],
      [1.8, 1.6, 0.58],
    ],
    grain: 17,
  },
  cork: {
    bands: [
      [1, 9, 1],
      [1.66, 6, 0.74],
      [2.81, 4, 0.34],
    ],
    modes: [[1, 0.32, 2]],
  },
  wood: {
    bands: [
      [1, 12, 0.65],
      [2.24, 7, 0.37],
    ],
    modes: [
      [1, 0.78, 0.5],
      [1.63, 0.41, 3],
      [2.71, 0.24, 5],
    ],
  },
  key: {
    bands: [[2.4, 2, 0.12]],
    modes: [
      [1, 1, 0],
      [2, 0.43, 2],
      [3.01, 0.21, 4],
      [4.02, 0.09, 6],
    ],
  },
  silk: {
    modes: [
      [1, 1, 0],
      [1.007, 0.36, 1],
      [2, 0.12, 3],
    ],
  },
  reed: {
    bands: [[1.5, 4, 0.18]],
    modes: [
      [1, 0.86, 0],
      [2, 0.13, 2],
      [3, 0.31, 1],
      [5, 0.09, 4],
    ],
  },
}

const TAU = 2 * Math.PI
const samples = (ms: number) => Math.round((SAMPLE_RATE * ms) / 1000)
const ease = (x: number) => x * x * (3 - 2 * x)

function addLayer(out: Float32Array, stroke: Stroke, seed: number) {
  const [delay, attack, release, material, hz, amount = 1, bend = 1] = stroke
  const { bands = [], modes = [], grain } = MATERIALS[material]
  const offset = samples(delay)
  const rise = samples(attack)
  const releaseSamples = samples(release)
  const length = rise + releaseSamples
  const voice = new Float32Array(length)
  const noise = new Float32Array(length)

  for (let i = 0; i < length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    noise[i] = seed / 2147483648 - 1
  }

  for (const [ratio, q, weight] of bands) {
    const c = 2 * Math.sin((Math.PI * hz * ratio) / SAMPLE_RATE)
    const scale = weight / Math.sqrt(c * q)
    let low = 0
    let band = 0
    for (let i = 0; i < length; i++) {
      low += c * band
      band += c * (noise[i]! - low - band / q)
      voice[i]! += scale * band
    }
  }

  let phase = 0
  let power = 0
  for (let i = 0; i < length; i++) {
    const t = i / length
    if (grain) {
      const cycles = (grain * i) / SAMPLE_RATE
      voice[i]! *= 1 + 0.31 * Math.sin(TAU * cycles * (1 - 0.27 * t)) + 0.14 * Math.sin(9 * cycles)
    }
    phase += ((TAU * hz) / SAMPLE_RATE) * (1 + (bend - 1) * ease(t))
    for (const [ratio, weight, damping] of modes) {
      voice[i]! +=
        weight *
        Math.sin(phase * ratio) *
        Math.exp((-damping * Math.max(0, i - rise)) / releaseSamples)
    }
    power += voice[i]! ** 2
  }

  const gain = power > 0 ? amount / Math.sqrt(power / length) : 0
  for (let i = 0; i < length; i++) {
    const x = i < rise ? i / rise : (length - 1 - i) / (length - 1 - rise)
    out[offset + i]! += voice[i]! * gain * ease(x) ** 1.35
  }
}

function addChimeTone(out: Float32Array, tone: ChimeTone, seed: number) {
  const offset = samples(tone.delay)
  const rise = Math.max(1, samples(tone.attack))
  const total = samples(tone.duration)
  const tailFade = Math.min(samples(82), Math.max(1, Math.floor((total - rise) * 0.25)))
  const tauSec = tone.tauMs / 1000
  const w = tone.weight

  for (let i = 0; i < total; i++) {
    const tSec = i / SAMPLE_RATE
    const env =
      i < rise
        ? Math.pow(Math.sin(Math.PI * 0.5 * (i / rise)), 1.35)
        : Math.exp(-(i - rise) / SAMPLE_RATE / tauSec)
    const rem = total - 1 - i
    const taper = rem < tailFade ? ease(rem / tailFade) : 1
    let val = 0
    const decaySec = Math.max(0, tSec - tone.attack / 1000)

    for (const [ratio, pWeight, dampFactor] of tone.partials) {
      const freq = tone.hz * ratio
      const pDecay = Math.exp((-decaySec * (dampFactor - 1)) / tauSec)
      val += pWeight * pDecay * Math.sin(TAU * freq * tSec)
    }

    if (offset + i < out.length) {
      out[offset + i]! += val * env * taper * w
    }
  }

  // Optional ultra-soft mallet puff filtered around tone.bodyNoise.hz
  if (tone.bodyNoise) {
    const bn = tone.bodyNoise
    const bRise = Math.max(1, samples(bn.attack))
    const bRel = Math.max(1, samples(bn.release))
    const bLen = bRise + bRel
    const c = 2 * Math.sin((Math.PI * bn.hz) / SAMPLE_RATE)
    let low = 0,
      band = 0
    const scale = bn.weight / Math.sqrt(Math.max(0.0001, c * bn.q))
    for (let i = 0; i < bLen; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const n = seed / 2147483648 - 1
      low += c * band
      band += c * (n - low - band / bn.q)
      const x = i < bRise ? i / bRise : (bLen - 1 - i) / Math.max(1, bLen - 1 - bRise)
      if (offset + i < out.length) {
        out[offset + i]! += band * scale * Math.pow(ease(x), 1.6)
      }
    }
  }
}

function renderChime(chime: Chime) {
  const tailMs = 140
  const endMs = Math.max(...chime.tones.map((t) => (t.delay || 0) + t.duration)) + tailMs
  const length = samples(endMs)
  const out = new Float32Array(length)

  chime.tones.forEach((tone, i) =>
    addChimeTone(out, tone, 42197 + i * 6151 + Math.round(tone.hz * 17)),
  )

  // Soft concourse diffuse reflections for gentle overhead space.
  const dry = out.slice()
  for (const [ms, level] of [
    [37, 0.088],
    [63, -0.056],
    [97, 0.039],
    [139, 0.022],
  ] as const) {
    const lag = samples(ms)
    for (let i = lag; i < length; i++) out[i]! += level * dry[i - lag]!
  }

  // Smooth final 36 ms to exact zero after reflections.
  const endFade = Math.min(samples(36), length)
  for (let i = 0; i < endFade; i++) {
    out[length - 1 - i]! *= ease(i / endFade)
  }

  return finishSamples(out, chime.lpfHz, 0.042, 0.015)
}

export function renderScoreSamples(score: SoundCue['score']): Float32Array {
  if ('tones' in score) return renderChime(score)
  const durationMs = Math.max(...score.map(([d, a, r]) => d + a + r)) + 81
  const length = samples(durationMs)
  const out = new Float32Array(length)

  score.forEach((stroke, i) => addLayer(out, stroke, 10331 + i * 7919 + stroke[1] * 373))

  // Low-level diffuse reflections preserve the soft onset and tail.
  const dry = out.slice()
  for (const [ms, level] of [
    [31, 0.064],
    [53, -0.042],
    [79, 0.028],
  ] as const) {
    const lag = samples(ms)
    for (let i = lag; i < length; i++) out[i]! += level * dry[i - lag]!
  }

  return finishSamples(out, 1100, 0.034, 0.0088)
}

function finishSamples(out: Float32Array, cutoffHz: number, peakLimit: number, rmsLimit: number) {
  const length = out.length
  // Two cascaded Butterworth low-pass sections.
  for (const q of [0.541196, 1.306563]) {
    const k = Math.tan((Math.PI * cutoffHz) / SAMPLE_RATE)
    const norm = 1 / (1 + k / q + k * k)
    const b = k * k * norm
    const a1 = 2 * (k * k - 1) * norm
    const a2 = (1 - k / q + k * k) * norm
    let x1 = 0
    let x2 = 0
    let y1 = 0
    let y2 = 0
    for (let i = 0; i < length; i++) {
      const x = out[i]!
      const y = b * (x + 2 * x1 + x2) - a1 * y1 - a2 * y2
      out[i] = y
      x2 = x1
      x1 = x
      y2 = y1
      y1 = y
    }
  }

  // Normalize loudest 100 ms to the cue family’s RMS limit with extra peak headroom.
  let peak = 0
  let sum = 0
  let max = 0
  const width = samples(100)
  for (let i = 0; i < length; i++) {
    sum += out[i]! ** 2 - (i >= width ? out[i - width]! ** 2 : 0)
    peak = Math.max(peak, Math.abs(out[i]!))
    max = Math.max(max, sum)
  }
  if (peak > 0 && max > 0) {
    const gain = Math.min(peakLimit / peak, rmsLimit / Math.sqrt(max / width))
    for (let i = 0; i < length; i++) out[i]! *= gain
  }

  return out
}

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function readSavedMuted(
  storage: Pick<Storage, 'getItem'> | null = defaultStorage(),
): boolean {
  if (!storage) return false
  try {
    return storage.getItem(SOUND_MUTED_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function saveMuted(
  muted: boolean,
  storage: Pick<Storage, 'setItem'> | null = defaultStorage(),
): boolean {
  if (!storage) return false
  try {
    storage.setItem(SOUND_MUTED_STORAGE_KEY, muted ? '1' : '0')
    return true
  } catch {
    return false
  }
}

type ActiveVoice = {
  source: AudioBufferSourceNode
  gain: GainNode
  channel?: string
}

type AudioContextCtor = typeof AudioContext

function audioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext ??
    null
  )
}

let ctx: AudioContext | null = null
const bufferCache = new Map<SoundId, AudioBuffer>()
const activeVoices = new Set<ActiveVoice>()
const mutedListeners = new Set<() => void>()
let muted = readSavedMuted()
let unlockInstalled = false

export function ensureContext(): AudioContext | null {
  if (ctx) return ctx
  const Ctor = audioContextCtor()
  if (!Ctor) return null
  try {
    ctx = new Ctor()
    return ctx
  } catch {
    return null
  }
}

function getBuffer(context: AudioContext, id: SoundId): AudioBuffer {
  const cached = bufferCache.get(id)
  if (cached) return cached
  const rendered = renderScoreSamples(SOUND_CUES[id].score)
  const buffer = context.createBuffer(1, rendered.length, SAMPLE_RATE)
  buffer.getChannelData(0).set(rendered)
  bufferCache.set(id, buffer)
  return buffer
}

function fadeOutVoice(context: AudioContext, voice: ActiveVoice) {
  activeVoices.delete(voice)
  try {
    const now = context.currentTime
    voice.gain.gain.setTargetAtTime(0, now, 0.014)
    voice.source.stop(now + 0.105)
  } catch {
    // Voice may already have stopped.
  }
}

export function silenceChannel(channel: string) {
  if (!ctx) return
  for (const voice of [...activeVoices]) {
    if (voice.channel === channel) fadeOutVoice(ctx, voice)
  }
}

export function silenceAll() {
  if (!ctx) return
  for (const voice of [...activeVoices]) {
    fadeOutVoice(ctx, voice)
  }
}

export function isSoundMuted(): boolean {
  return muted
}

export function setSoundMuted(next: boolean) {
  if (muted === next) return
  muted = next
  saveMuted(next)
  if (next) silenceAll()
  for (const listener of mutedListeners) listener()
}

export function subscribeSoundMuted(listener: () => void): () => void {
  mutedListeners.add(listener)
  return () => {
    mutedListeners.delete(listener)
  }
}

export function installAudioUnlock() {
  if (unlockInstalled || typeof window === 'undefined') return
  unlockInstalled = true

  const unlock = () => {
    const context = ensureContext()
    if (!context) return
    if (context.state === 'suspended') {
      void context.resume().catch(() => {})
    }
    if (context.state === 'running') {
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('keydown', unlock, true)
    }
  }

  window.addEventListener('pointerdown', unlock, { capture: true, passive: true })
  window.addEventListener('keydown', unlock, { capture: true, passive: true })
}

export interface PlaySoundOptions {
  /** Relative scale on top of the cue's tuned level (default 1). */
  gain?: number
  /** Voices sharing a channel replace each other softly (used for timer pulses). */
  channel?: string
}

function startVoice(context: AudioContext, id: SoundId, options?: PlaySoundOptions) {
  if (muted) return
  if (options?.channel) silenceChannel(options.channel)

  const buffer = getBuffer(context, id)
  const source = context.createBufferSource()
  const gainNode = context.createGain()
  const scale = Math.max(0, Math.min(1.5, options?.gain ?? 1))

  source.buffer = buffer
  gainNode.gain.value = DEFAULT_VOLUME * SOUND_CUES[id].level * scale
  source.connect(gainNode).connect(context.destination)

  const voice: ActiveVoice = { source, gain: gainNode, channel: options?.channel }
  activeVoices.add(voice)

  source.onended = () => {
    activeVoices.delete(voice)
    source.disconnect()
    gainNode.disconnect()
  }

  source.start()
}

export function playSound(id: SoundId, options?: PlaySoundOptions) {
  if (muted) return
  const context = ensureContext()
  if (!context) return

  if (context.state === 'running') {
    startVoice(context, id, options)
    return
  }

  if (context.state === 'suspended') {
    const requestedAt = typeof performance !== 'undefined' ? performance.now() : Date.now()
    void context
      .resume()
      .then(() => {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
        // Drop cues that sat waiting for a future user gesture instead of bursting later.
        if (muted || context.state !== 'running' || now - requestedAt > 150) return
        startVoice(context, id, options)
      })
      .catch(() => {})
  }
}
