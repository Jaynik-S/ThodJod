/* Original miniature Foley scores. Each stroke is a material + Hz, then
   optional delay in milliseconds and relative strength, e.g. w330@40/0.6.
   The paper and cloth voices use Hz as a moving filter centre. */
(() => {
  const voices = {
    // duration (ms), attack (ms), peak, pitch ratio at onset, resonant modes
    w: [115, 1.8, .14, 1.07, [[1,1],[2.71,.36],[4.12,.12]]], // wood
    k: [48, .8, .095, 1.16, [[1,1],[1.58,.58],[2.35,.31]]], // edge
    t: [145, 3, .19, 1.48, [[1,1],[1.93,.28]]], // padded table
    m: [310, 4, .12, 1.012, [[1,1],[2,.21],[3.98,.16]]], // mallet
    b: [620, 7, .092, 1, [[1,1],[2.01,.16],[3.51,.13],[5.04,.04]]],
    p: [235, 2, .105, 1.028, [[1,1],[2,.48],[3,.23],[4,.09]]],
    // duration, attack, peak, end frequency multiplier, grain rate
    f: [48, 1, .105, .55, 0], // paper flick
    s: [162, 24, .08, .38, 58], // slide
    r: [148, 39, .082, 2.1, 37], // lift
    h: [238, 46, .068, .63, 12], // felt
    a: [290, 13, .087, .58, 27], // riffle
  }
  let ctx
  const active = new Set()
  const cache = new Map()
  function render(score) {
    const strokes = score.split(' ').map(token => {
      const [,key,hz,delay,level] = /^([a-z])(\d+)(?:@(\d+))?(?:\/([.\d]+))?$/.exec(token)
      return { key, hz:+hz, delay:+delay || 0, level:+(level ?? 1), voice:voices[key] }
    })
    const rate = ctx.sampleRate
    const length = Math.ceil(rate * Math.max(...strokes.map(x => x.delay + x.voice[0])) / 1000) + 2
    const buffer = ctx.createBuffer(1,length,rate)
    const out = buffer.getChannelData(0)
    let seed = 4351
    for (const {key,hz,delay,level,voice} of strokes) {
      const [duration, attack, volume, bend, modes] = voice
      const offset = Math.round(rate * delay / 1000)
      let phase = 0, low = 0, band = 0
      const tonal = Array.isArray(modes)
      for (let i=0; i<duration*rate/1000; i++) {
        const ms = i*1000/rate, x = ms/duration
        const fade = Math.min(1,ms/attack) * Math.min(1,(duration-ms)/6)
        let sample = 0
        if (tonal) {
          phase += 2*Math.PI*hz/rate * (1+(bend-1)*Math.exp(-ms/12))
          for (const [ratio, weight] of modes) {
            sample += weight*Math.sin(phase*ratio)*Math.exp(-x*(4.9+ratio*.86))
          }
        } else {
          seed = (Math.imul(seed,1664525)+1013904223) >>> 0
          const noise = seed/2147483648-1
          const freq = Math.min(rate*.105,hz*bend**x)
          const coeff = 2*Math.sin(Math.PI*freq/rate)
          low += coeff*band
          band += coeff*(noise-low-.82*band)
          const grit = key === 'a' ? .9 : .38
          const grain = modes ? 1-grit*.5+grit*.5*Math.cos(2*Math.PI*modes*ms/1000*(1+x*.32)) : 1
          sample = band*grain*(1-x)**(key==='f' ? 2.6 : 1.1)
        }
        out[offset+i] += sample * fade * volume * level
      }
    }
    return buffer
  }
  window.silence = () => {
    if (!ctx) return
    const now = ctx.currentTime
    for (const {source,gain} of active) {
      gain.gain.setTargetAtTime(0,now,.003)
      source.stop(now+.018)
    }
    active.clear()
  }
  window.audition = (cue,index,volume=0.7) => {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)()
    if (ctx.state === 'suspended') void ctx.resume()
    window.silence()
    const score = cue.scores[index]
    if (!cache.has(score)) cache.set(score,render(score))
    const source = ctx.createBufferSource(), gain = ctx.createGain()
    source.buffer = cache.get(score)
    gain.gain.value = Math.max(0,Math.min(1,volume))
    source.connect(gain).connect(ctx.destination)
    const entry = {source,gain}
    active.add(entry)
    source.onended = () => { active.delete(entry); source.disconnect(); gain.disconnect() }
    source.start()
  }
})()
