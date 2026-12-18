export type Rng = () => number

// Production supplies fresh random words for every shuffle step. A numeric
// seed is convenient for deterministic fixtures and property tests.
export type Entropy = number | Uint32Array
export function createRng(seed: Entropy): Rng {
  if (typeof seed !== 'number') {
    let index = 0
    return () => {
      if (index >= seed.length) throw new Error('Insufficient random input')
      return seed[index++] / 4294967296
    }
  }
  if (!Number.isFinite(seed)) {
    throw new Error('Invalid seed')
  }
  let state = Math.trunc(seed) >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = out[i]!
    out[i] = out[j]!
    out[j] = tmp
  }
  return out
}
