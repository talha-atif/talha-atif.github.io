import { useSyncExternalStore } from 'react'
import { arcade } from './demos/arcade'
import { board, type Algo } from './demos/path'
import { heatmap, type Mode } from './heatmap'
import { signal } from './signal'
import { setSound, sound, soundWanted } from './sound'

/** plugged: the email link is being touched. joined: the last cable was plugged in on purpose, and stays. */
/** The few pieces of state shared by the page and the 3D scene (both can flip the switch). */
type UI = { mode: Mode; low: number; high: number; plugged: boolean; joined: boolean; sound: boolean; paused: boolean; algo: Algo; playing: boolean; dark: boolean }
let state: UI = { mode: heatmap.mode, low: heatmap.low, high: heatmap.high, plugged: false, joined: false, sound: soundWanted, paused: false, algo: board.algo, playing: false, dark: document.documentElement.dataset.look === 'dark' }
const subs = new Set<() => void>()

export function setUI(next: Partial<UI>) {
  state = { ...state, ...next }
  if (next.mode) heatmap.setMode(next.mode)
  if (next.low !== undefined || next.high !== undefined) heatmap.setRange(state.low, state.high)
  if (next.paused !== undefined) signal.paused = next.paused
  if (next.sound !== undefined) setSound(next.sound)
  if (next.algo) board.setAlgo(next.algo)
  if (next.playing !== undefined) arcade.take(next.playing)
  if (next.dark !== undefined) {
    const look = next.dark ? 'dark' : 'light'
    document.documentElement.dataset.look = look
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--ground').trim())
    try { localStorage.setItem('theme', look) } catch { /* private browsing: the choice just isn't remembered */ }
  }
  subs.forEach((f) => f())
}
/** The heat map's range. Its two ends stay at least 0.1 apart. Used by the sliders and the 3D knobs. */
export function setWeakest(v: number) {
  const low = Math.min(0.6, Math.max(0, v))
  if (Math.floor(low * 25) !== Math.floor(state.low * 25)) sound.tick()
  setUI({ low, high: Math.max(state.high, low + 0.1) })
}
export function setStrongest(v: number) {
  const high = Math.min(1, Math.max(0.1, v))
  if (Math.floor(high * 25) !== Math.floor(state.high * 25)) sound.tick()
  setUI({ high, low: Math.min(state.low, high - 0.1) })
}

export const getUI = () => state
export const useUI = () =>
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, getUI)
