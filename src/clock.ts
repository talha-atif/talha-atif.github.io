import { sound } from './sound'

/**
 * The hour shown in the room. It is the visitor's own time, until someone turns the hands of the
 * clock on the wall. Five seconds after they let go, it goes back.
 */
const WAIT = 5000

const real = () => {
  const d = new Date()
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600
}
const wrap = (h: number) => ((h % 24) + 24) % 24

export const clock = {
  /** The hour set by hand, or null for the real one. */
  set: null as number | null,
  held: false,
  letGo: 0,

  now: () => (clock.set === null ? real() : wrap(clock.set)),
  grab() { clock.held = true; clock.set ??= real() },
  turn(hours: number) {
    const before = clock.set ?? real()
    clock.set = before + hours
    if (Math.floor(clock.set * 4) !== Math.floor(before * 4)) sound.tick() // every quarter of an hour
  },
  release() { clock.held = false; clock.letGo = performance.now() },

  /** Winds back to the real time, the short way around. */
  step(dt: number, jump: boolean) {
    if (clock.set === null || clock.held || performance.now() - clock.letGo < WAIT) return
    const away = wrap(real() - clock.set + 12) - 12
    if (jump || Math.abs(away) < 0.01) clock.set = null
    else clock.set += Math.sign(away) * Math.min(Math.abs(away), dt * (0.4 + Math.abs(away) * 2.2))
  },
}
