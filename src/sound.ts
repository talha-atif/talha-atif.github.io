/**
 * Small sounds for the bench, made in code. On by default, but browsers keep a page silent until the
 * visitor has clicked, tapped or pressed a key. Turning them off is remembered for the next visit.
 */
let ctx: AudioContext | null = null
let out: GainNode
let hiss: AudioBuffer
let on = true
let touched = false
try { on = localStorage.getItem('sound') !== 'off' } catch { /* private browsing */ }
export const soundWanted = on
let lastTick = 0

export function setSound(next: boolean) {
  on = next
  try { localStorage.setItem('sound', on ? 'on' : 'off') } catch { /* the choice just isn't remembered */ }
  if (on) wake()
  else ctx?.suspend()
}

function wake() {
  if (!touched) return
  if (!ctx) {
    ctx = new AudioContext()
    out = ctx.createGain()
    out.gain.value = 0.5
    out.connect(ctx.destination)
    hiss = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate)
    const d = hiss.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  if (ctx.state !== 'running') ctx.resume()
}
for (const e of ['pointerdown', 'pointerup', 'click', 'keydown']) {
  window.addEventListener(e, () => { touched = true; if (on) wake() }, { capture: true, passive: true })
}

/** A short burst of filtered noise: the click of plastic and metal. */
function snap(at: number, pitch: number, length: number, loud: number, q = 1.2) {
  const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain()
  s.buffer = hiss
  f.type = 'bandpass'; f.frequency.value = pitch; f.Q.value = q
  g.gain.setValueAtTime(loud, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + length)
  s.connect(f).connect(g).connect(out)
  s.start(at, Math.random() * 0.05, length)
}
/** A tone that falls slightly and fades: weight, or a small bell. */
function tone(at: number, from: number, to: number, length: number, loud: number, attack = 0.002) {
  const o = ctx!.createOscillator(), g = ctx!.createGain()
  o.frequency.setValueAtTime(from, at)
  o.frequency.exponentialRampToValueAtTime(to, at + length)
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(loud, at + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, at + length)
  o.connect(g).connect(out)
  o.start(at)
  o.stop(at + length + 0.02)
}
function play(f: (t: number) => void) {
  if (!on || !ctx) return
  if (ctx.state === 'running') { f(ctx.currentTime + 0.005); return }
  // The very first click also starts the sound system, which takes a moment. Too late is worse than silent.
  const asked = performance.now()
  ctx.resume().then(() => { if (on && performance.now() - asked < 200) f(ctx!.currentTime + 0.005) }, () => {})
}

export const sound = {
  click: () => play((t) => { snap(t, 2600, 0.03, 0.5); tone(t, 210, 120, 0.05, 0.18); snap(t + 0.045, 1700, 0.025, 0.25) }),
  /** Many of these can follow each other while something turns, so they are quiet and never closer than 28 ms. */
  tick: () => {
    const now = performance.now()
    if (now - lastTick < 28) return
    lastTick = now
    play((t) => snap(t, 3400, 0.018, 0.22, 3))
  },
  plugIn: () => play((t) => { snap(t, 900, 0.05, 0.6); tone(t, 130, 62, 0.16, 0.6); snap(t + 0.05, 2300, 0.03, 0.4) }),
  plugOut: () => play((t) => { snap(t, 1500, 0.05, 0.45); tone(t, 95, 150, 0.08, 0.3) }),
  /** The arcade, only while a visitor is playing: up for a jump, down for a crash. */
  jump: () => play((t) => { tone(t, 330, 660, 0.13, 0.22); snap(t, 1800, 0.02, 0.12) }),
  crash: () => play((t) => { snap(t, 420, 0.16, 0.7, 0.8); tone(t, 240, 70, 0.3, 0.4) }),
  /** The last cable: the plug, then the stars. */
  stars: () => play((t) => {
    [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => tone(t + 0.35 + i * 0.17, f, f * 0.998, 2.6, 0.075, 0.03))
    tone(t + 0.2, 130.8, 130.6, 3.6, 0.13, 0.7)
  }),
}
