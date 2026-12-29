// Each gesture layers short noise excitations. No oscillators or pitched sequences.
// [attack fraction, movement of spectral centre, texture depth, resonances]
// Resonances: centre frequency, Q, relative strength.
(() => {
  const materials = {
    paper: [.32, .42, .64, [[620,1.4,.53],[1580,1.2,1],[3180,1.5,.56]]],
    lift: [.57, -.42, .45, [[530,1,.5],[1240,1.4,1],[2550,1,.52]]],
    felt: [.39, .28, .38, [[235,1.3,.64],[580,1.1,1],[1450,1.3,.47]]],
    edge: [.045, .27, .16, [[460,3,.65],[1040,2.5,1],[2350,2,.68],[3920,2,.29]]],
    pad: [.062, .06, .12, [[119,3,1],[208,2.6,.9],[370,2,.49],[760,1.2,.25]]],
    oak: [.028, 0, .08, [[176,8,1],[298,7,.81],[480,5,.61],[930,3,.41]]],
    cork: [.05, .08, .23, [[265,4,.73],[468,4,1],[930,2,.52],[1730,2,.23]]],
    room: [.23, 0, .14, [[102,7,.82],[162,9,1],[242,7,.48],[395,4,.23]]],
    fan: [.21, .34, .88, [[395,1.5,.6],[850,1.4,.83],[1870,1.7,1],[3210,1.5,.41]]],
  }
  const rate = 32000
  let ctx
  const cache = new Map(), active = new Set()
  function render(score) {
    const length = Math.ceil(Math.max(...score.map(([,ms,d]) => ms+d))*rate/1000)
    const buffer = ctx.createBuffer(1,length,rate)
    const out = buffer.getChannelData(0)
    let seed = 7825
    function random() {
      seed = (Math.imul(1664525,seed)+1013904223) >>> 0
      return seed / 2147483648 - 1
    }
    for (const [name,ms,duration,level,scale=1] of score) {
      const [attack,sweep,texture,modes] = materials[name]
      const start = Math.round(ms*rate/1000)
      const count = Math.round(duration*rate/1000)
      const noise = new Float32Array(count)
      const signal = new Float32Array(count)
      let from = 0, to = random(), phase = 0
      // Uneven contact pressure between the fibres as the card travels.
      for (let i=0; i<count; i++) {
        if (phase >= 1) { phase--; from=to; to=random() }
        const pressure = from+(to-from)*phase
        noise[i] = random()*(1+texture*pressure)
        phase += (name === 'fan' ? 86 : 145)*(1+.4*to)/rate
      }
      for (const [hz,q,weight] of modes) {
        let low=0, band=0
        for (let i=0; i<count; i++) {
          const f = hz*scale*(1+sweep*(.5-i/count))
          const c = 2*Math.sin(Math.PI*f/rate)
          low += c*band
          band += c*(noise[i]-low-band/q)
          signal[i] += band*weight/Math.sqrt(c*q)
        }
      }
      for (let i=0; i<count; i++) {
        const x=i/count
        const envelope = x<attack ? Math.sin(1.5708*x/attack)**2 :
          ((1-x)/(1-attack))**(attack<.1 ? 4.6 : 1.8)
        out[start+i] += level*envelope*signal[i]
      }
    }
    // Match energy over the loudest 100 ms, preserving each action's intended level.
    let sum=0, max=0, peak=0
    for (let i=0; i<length; i++) {
      sum += out[i]**2 - (i>=3200 ? out[i-3200]**2 : 0)
      max=Math.max(max,sum)
      peak=Math.max(peak,Math.abs(out[i]))
    }
    const gain=Math.min(.36/peak,.048/Math.sqrt(max/3200))
    for(let i=0; i<length; i++) out[i]*=gain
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
    gain.gain.value = Math.max(0,Math.min(1,volume)) * cue.level
    source.connect(gain).connect(ctx.destination)
    const entry = {source,gain}
    active.add(entry)
    source.onended = () => { active.delete(entry); source.disconnect(); gain.disconnect() }
    source.start()
  }
})()
