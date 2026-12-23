import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'

/** Pixels drawn per page pixel. The second step is still sharp enough to read every label. */
const FULL = Math.min(1.75, window.devicePixelRatio)
export const SHARPNESS = [FULL, Math.max(Math.min(1.35, FULL), FULL * 0.78)]

const WINDOW = 2, SLOW = 24, RETRY = 30 // seconds, frames per second, seconds

/**
 * Draws fewer pixels on a computer that can't keep up, but only if that helps. Browsers often hold
 * a page at 30 frames per second to save the battery; then fewer pixels would only make it blurry.
 */
export function Quality({ step, set }: { step: number; set: (step: number) => void }) {
  const m = useRef({ time: 0, frames: 0, slow: 0, before: 0, tries: 0, last: 0, rest: 0 })
  useFrame(() => {
    const q = m.current, now = performance.now() / 1000, dt = now - q.last
    q.last = now
    if (dt > 0.5) { q.time = q.frames = q.slow = 0; return } // another tab, or something loading
    q.time += dt
    q.frames++
    q.rest += dt
    if (q.time < WINDOW) return
    const fps = q.frames / q.time
    q.time = q.frames = 0
    if (step === 0) {
      q.slow = fps < SLOW ? q.slow + 1 : 0
      if (q.slow < 2 || q.tries >= 2) return // slow for four seconds, and twice at most
      Object.assign(q, { slow: 0, before: fps, rest: 0, tries: q.tries + 1 })
      set(1)
    } else if (q.before) {
      if (fps < q.before * 1.15) set(0) // no real difference: sharp is better
      q.before = 0
    } else if (q.rest > RETRY && fps > 50 && q.tries < 2) set(0) // it was only busy for a moment
  })
  return null
}
