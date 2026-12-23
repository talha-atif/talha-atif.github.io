import { useSyncExternalStore } from 'react'
import { sound } from '../sound'

/**
 * A small built-in test for the bench.
 *
 * Every 100 ms a numbered pulse travels from the joystick down the cable.
 *  - The monitor runs all the time. It only watches whether pulses still arrive at each instrument,
 *    so it sees symptoms: a frozen instrument still receives pulses and looks healthy.
 *  - The full test stops and checks one thing at a time: does the cable carry a pulse, and does the
 *    instrument answer a question? That finds the cause.
 */
export const UNITS = ['Joystick', 'Heat map', 'Fault finder', 'Cyber range', 'Pathfinder', 'Arcade', 'Cockpit']
export type Status = 'ok' | 'lost' | 'testing' | 'cable' | 'frozen' | 'waiting'

const N = UNITS.length
const none = () => new Array<boolean>(N).fill(false)
const START = 'Monitoring. Every signal is arriving.'

const lastPulse = new Array<number>(N).fill(0)
let pulse = 0
let clock = 0
let step = 0
let snapshot = 0
let quietFor = 0 // ticks to wait before the monitor's message replaces another one
let mute: boolean[] = none() // instruments that did not answer in the last full test
const subs = new Set<() => void>()
const changed = () => { snapshot++; subs.forEach((f) => f()) }

/** What an instrument on the bench would really do. */
const world = {
  carries: (i: number) => !bit.cut[i],
  answers: (i: number, question: number) => (bit.frozen[i] ? null : question),
}

function sendPulse() {
  pulse++
  let carried = true
  for (let i = 0; i < N; i++) {
    if (!world.carries(i)) carried = false
    if (carried) lastPulse[i] = pulse
    if (world.answers(i, pulse) === null) carried = false // a frozen instrument passes nothing on
  }
}

function monitor() {
  sendPulse()
  if (bit.running) return
  let news = false
  let lost = 0
  for (let i = 0; i < N; i++) {
    const quiet = pulse - lastPulse[i] > 4
    if (quiet) lost++
    const known = bit.status[i] === 'cable' || bit.status[i] === 'frozen'
    const next: Status = known ? bit.status[i] : quiet ? 'lost' : 'ok'
    if (next !== bit.status[i]) { bit.status[i] = next; news = true }
  }
  if (!bit.found && quietFor-- <= 0) {
    const message = lost
      ? `Monitoring. ${lost === 1 ? 'One instrument has' : `${lost} instruments have`} stopped receiving, cause unknown.`
      : START
    if (message !== bit.message) { bit.message = message; news = true }
  }
  if (news) changed()
}

function report() {
  const cables: string[] = [], frozen: string[] = []
  let first = N
  for (let i = 0; i < N; i++) {
    if (bit.status[i] === 'cable') cables.push(`the cable into the ${UNITS[i].toLowerCase()} is out`)
    if (mute[i]) frozen.push(`the ${UNITS[i].toLowerCase()} is frozen`)
    if (first === N && (bit.status[i] === 'cable' || bit.status[i] === 'frozen')) first = i
  }
  const all = [...cables, ...frozen]
  if (!all.length) return 'Test passed. Every cable carries and every instrument answers.'
  if (all.length > 3) return `Found ${cables.length} loose cables and ${frozen.length} frozen instruments. At this point I’d repair everything.`
  const healthy = bit.status.slice(first + 1).filter((s) => s === 'lost').length
  return `Found it: ${all.length === 3 ? `${all[0]}, ${all[1]}, and ${all[2]}` : all.join(', and ')}.` +
    (healthy ? ` ${healthy === 1 ? 'One other instrument is' : `${healthy} others are`} healthy and just waiting for a signal.` : '')
}

export const bit = {
  cut: none(), // cut[i]: the cable into instrument i
  frozen: none(),
  status: new Array<Status>(N).fill('ok'),
  message: START,
  running: false,
  found: false,
  active: false, // the section is on screen, so cables and instruments can be broken

  /** Is instrument i receiving and working? */
  live: (i: number) => { for (let k = 0; k <= i; k++) if (bit.cut[k] || bit.frozen[k]) return false; return true },
  /** Is it cut off by something before it? */
  dark: (i: number) => bit.cut[i] || (i > 0 && !bit.live(i - 1)),

  setActive(on: boolean) {
    if (bit.active === on) return
    bit.active = on
    clearInterval(clock)
    if (on) clock = window.setInterval(monitor, 100)
    else bit.repair() // never leave the rest of the page broken
    changed()
  },
  toggle(kind: 'cut' | 'frozen', i: number) {
    if (bit.running) return
    bit[kind][i] = !bit[kind][i]
    if (kind === 'cut') (bit.cut[i] ? sound.plugOut : sound.plugIn)()
    bit.found = false
    for (let k = 0; k < N; k++) if (bit.status[k] === 'cable' || bit.status[k] === 'frozen') bit.status[k] = 'ok'
    quietFor = 6
    changed()
  },
  surprise() {
    const free: ['cut' | 'frozen', number][] = []
    for (let i = 0; i < N; i++) {
      if (i > 0 && !bit.cut[i]) free.push(['cut', i])
      if (!bit.frozen[i]) free.push(['frozen', i])
    }
    if (bit.running || !free.length) return
    bit.toggle(...free[Math.floor(Math.random() * free.length)])
    bit.message = 'Something just broke. The monitor only sees symptoms.'
    quietFor = 25
    changed()
  },
  repair() {
    if (bit.cut.includes(true)) sound.plugIn()
    clearTimeout(step)
    bit.cut.fill(false)
    bit.frozen.fill(false)
    bit.status.fill('ok')
    lastPulse.fill(pulse)
    bit.running = bit.found = false
    bit.message = START
    changed()
  },
  test() {
    if (bit.running) return
    bit.running = true
    bit.found = true
    bit.status.fill('waiting')
    mute = none()
    bit.message = 'Full test running, one instrument at a time.'
    const check = (i: number) => {
      if (i === N) {
        bit.running = false
        bit.message = report()
        changed()
        return
      }
      bit.status[i] = 'testing'
      changed()
      step = window.setTimeout(() => {
        const question = Math.floor(Math.random() * 1e6)
        mute[i] = world.answers(i, question) !== question
        bit.status[i] = !world.carries(i) ? 'cable'
          : mute[i] ? 'frozen'
          : pulse - lastPulse[i] > 4 ? 'lost' : 'ok'
        check(i + 1)
      }, 330)
    }
    check(0)
  },
}

export const useBit = () => {
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => snapshot)
  return bit
}
