// Offline synthesis at a fixed rate keeps the filter response consistent across devices.
(() => {
  const rate = 32000
  const samples = ms => Math.round(rate * ms / 1000)
  const ease = x => x*x*(3-2*x)
  const tau = 2*Math.PI
  const cache = new Map()
  let ctx, active

  // A leaky integrator makes brown noise. Two gentle high passes remove rumble,
  // then three low passes soften the moving brush band without resonant peaks.
  function layer(out, stroke, seed) {
    const [delay, attack, release, low, start, end, amount] = stroke
    const offset = samples(delay), rise = samples(attack), length = rise + samples(release)
    const voice = new Float32Array(length)
    const pole = hz => 1-Math.exp(-tau*hz/rate)
    const hp = pole(low)
    let brown=0, bass=0, bottom=0, a=0, b=0, c=0, phase=0, power=0
    for (let i=0; i<length; i++) {
      const freq = start + (end-start)*ease(i/length)
      if (low) {
        seed = (Math.imul(seed,1664525)+1013904223) >>> 0
        brown = .996*brown + seed/2147483648 - 1
        bass += hp*(brown-bass)
        bottom += hp*(brown-bass-bottom)
        const lp = pole(freq)
        a += lp*(brown-bass-bottom-a)
        b += lp*(a-b)
        c += lp*(b-c)
        voice[i] = c
      } else {
        // Slowly drifting, pure fundamental tucked beneath the air.
        phase += tau*freq/rate
        voice[i] = Math.sin(phase)
      }
      power += voice[i]**2
    }
    const gain = amount / Math.sqrt(power/length)
    for (let i=0; i<length; i++) {
      const x = i<rise ? i/rise : (length-1-i)/(length-1-rise)
      out[offset+i] += voice[i]*gain*ease(x)**1.35
    }
  }

  function render(score) {
    const length = samples(Math.max(...score.map(([d,a,r])=>d+a+r))+81)
    const buffer = ctx.createBuffer(1,length,rate)
    const out = buffer.getChannelData(0)
    score.forEach((stroke,i)=>layer(out,stroke,10331+i*7919+stroke[1]*373))
    // Low-level diffuse reflections. All copies retain the soft onset and tail.
    const dry = out.slice()
    for (const [ms,level] of [[31,.064],[53,-.042],[79,.028]]) {
      const lag = samples(ms)
      for (let i=lag; i<length; i++) out[i] += level*dry[i-lag]
    }
    // Two cascaded Butterworth sections at 1.1 kHz remove residual edge.
    for (const q of [.541196,1.306563]) {
      const k = Math.tan(Math.PI*1100/rate)
      const norm = 1/(1+k/q+k*k)
      const b = k*k*norm, a1 = 2*(k*k-1)*norm, a2 = (1-k/q+k*k)*norm
      let x1=0,x2=0,y1=0,y2=0
      for(let i=0; i<length; i++) {
        const x = out[i]
        const y = b*(x+2*x1+x2)-a1*y1-a2*y2
        out[i]=y
        x2=x1; x1=x; y2=y1; y1=y
      }
    }
    // Set the loudest 100 ms to at most -41 dBFS RMS and leave extra peak headroom.
    let peak=0, sum=0, max=0
    const width = samples(100)
    for (let i=0; i<length; i++) {
      sum += out[i]**2 - (i>=width ? out[i-width]**2 : 0)
      peak = Math.max(peak,Math.abs(out[i]))
      max = Math.max(max,sum)
    }
    const gain = Math.min(.034/peak,.0088/Math.sqrt(max/width))
    for (let i=0; i<length; i++) out[i] *= gain
    return buffer
  }
  window.silence = () => {
    if (!active) return
    const {source,gain} = active
    const now = ctx.currentTime
    gain.gain.setTargetAtTime(0,now,.014)
    source.stop(now+.105)
    active = null
  }
  window.audition = (cue,index,volume=.75) => {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)()
    if (ctx.state==='suspended') void ctx.resume()
    window.silence()
    const score = cue.scores[index]
    if (!cache.has(score)) cache.set(score,render(score))
    const source = ctx.createBufferSource(), gain = ctx.createGain()
    source.buffer = cache.get(score)
    gain.gain.value = Math.max(0,Math.min(1,volume))*cue.level
    source.connect(gain).connect(ctx.destination)
    active = {source,gain}
    source.onended = () => {
      if (active?.source === source) active = null
      source.disconnect()
      gain.disconnect()
    }
    source.start()
  }
})()
