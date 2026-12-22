import { arcade } from './demos/arcade'
import { bit } from './demos/bit'
import { fault } from './demos/fault'
import { heatmap } from './heatmap'

/**
 * The visitor's cursor, treated as a live signal. Every instrument reads from here.
 * Plain mutable state on purpose: it changes every frame and must not re-render React.
 */
export const TRACE = 140
const STEP = 1000 / 30

export const signal = {
  x: 0.35, // smoothed, 0..1
  y: 0.5,
  speed: 0,
  tick: 0, // goes up once per sample
  paused: false,
  spike: 0, // added to the trace once, by "Inject a fault"
  trace: new Float32Array(TRACE).fill(0.4), // newest first
  /** Counts as activity, so the signal runs for a moment even without a moving pointer. */
  poke() { lastMove = performance.now() },
  reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
}

let targetX = 0.35
let targetY = 0.5
let lastMove = -1e9
let last = 0
let acc = 0

function onMove(e: PointerEvent) {
  targetX = Math.min(1, Math.max(0, e.clientX / window.innerWidth))
  targetY = Math.min(1, Math.max(0, e.clientY / window.innerHeight))
  lastMove = performance.now()
}

function sample() {
  signal.tick++
  if (bit.live(1)) heatmap.push(signal.x, signal.y)
  if (!bit.live(2)) return
  signal.trace.copyWithin(1, 0, TRACE - 1)
  signal.trace[0] = signal.x + signal.spike
  signal.spike = 0
  fault.update()
}

function frame(now: number) {
  raf = requestAnimationFrame(frame)
  const dt = Math.min(100, now - last)
  last = now
  if (bit.live(5)) arcade.step(dt)
  const idle = now - lastMove > 2500

  // Nobody at the controls: drift slowly so the bench is not dead (and so phones see something).
  if (idle && !signal.reduced) {
    targetX = 0.5 + 0.3 * Math.sin(now / 1900) + 0.08 * Math.sin(now / 430)
    targetY = 0.5 + 0.3 * Math.cos(now / 2600)
  }
  if (signal.paused || (signal.reduced && idle)) return

  const k = 1 - Math.exp(-dt / 70)
  const before = signal.x
  signal.x += (targetX - signal.x) * k
  signal.y += (targetY - signal.y) * k
  signal.speed += (Math.min(1, Math.abs(signal.x - before) * 40) - signal.speed) * 0.15

  acc = Math.min(acc + dt, STEP * 2)
  while (acc >= STEP) {
    acc -= STEP
    sample()
  }
}

let raf = 0
export function startSignal() {
  // Fill the screens with a little history, so nothing starts empty.
  for (let i = 0; i < 230; i++) {
    signal.x = 0.45 + 0.26 * Math.sin(i / 21) + 0.07 * Math.sin(i / 6)
    sample()
  }
  targetX = signal.x
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  const onPref = () => { signal.reduced = mq.matches }
  mq.addEventListener('change', onPref)
  window.addEventListener('pointermove', onMove, { passive: true })
  window.addEventListener('pointerdown', onMove, { passive: true })
  last = performance.now()
  raf = requestAnimationFrame(frame)
  return () => {
    cancelAnimationFrame(raf)
    mq.removeEventListener('change', onPref)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerdown', onMove)
  }
}
