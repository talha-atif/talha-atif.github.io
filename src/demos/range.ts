/**
 * A scripted cyber range. Nothing here touches a network: every log line is written below.
 * The detector is real, though simple. It reads the lines one by one and raises an alarm when
 * one address probes many ports or fails to log in many times.
 */
const W = 640, H = 330, ROWS = 9
const canvas = document.createElement('canvas')
canvas.width = W
canvas.height = H
const ctx = canvas.getContext('2d')!

type Line = { box: number; from: string; text: string; bad?: boolean }
export const BOXES = ['web', 'auth', 'db', 'logs']

const CALM: Line[] = [
  { box: 0, from: '192.0.2.14', text: 'GET /index 200' },
  { box: 1, from: '192.0.2.31', text: 'login ok' },
  { box: 2, from: '192.0.2.14', text: 'query 12 ms' },
  { box: 3, from: 'internal', text: 'rotate ok' },
  { box: 0, from: '192.0.2.77', text: 'GET /status 200' },
]
const X = '203.0.113.9' // reserved for documentation, belongs to nobody
const ATTACK: Line[] = [
  { box: 0, from: X, text: 'probe port 22' },
  { box: 0, from: X, text: 'probe port 80' },
  CALM[0],
  { box: 2, from: X, text: 'probe port 3306' },
  { box: 1, from: X, text: 'login failed' },
  { box: 1, from: X, text: 'login failed' },
  CALM[2],
  { box: 1, from: X, text: 'login failed' },
  { box: 1, from: X, text: 'login failed' },
]

let lines: Line[] = CALM.slice(0, 4)
let timer = 0
const subs = new Set<(message: string) => void>()

function draw() {
  ctx.fillStyle = '#2b1b2e'
  ctx.fillRect(0, 0, W, H)
  ctx.font = '700 23px B612, sans-serif'
  ctx.textBaseline = 'middle'
  const from = Math.max(0, lines.length - ROWS)
  lines.slice(from).forEach((l, i) => {
    const y = 24 + i * 35
    if (l.bad) {
      ctx.fillStyle = '#a02d1e'
      ctx.fillRect(6, y - 16, W - 12, 32)
    }
    ctx.fillStyle = l.bad ? '#ffffff' : '#bda9c2'
    ctx.fillText(BOXES[l.box], 18, y)
    ctx.fillText(l.from, 110, y)
    ctx.fillStyle = l.bad ? '#ffffff' : '#f1f4ea'
    ctx.fillText(l.text, 330, y)
  })
  range.version++
}

/** Returns the reason, once the lines so far look like an attack. */
function detect(seen: Line[]) {
  const failed = new Map<string, number>()
  const probes = new Map<string, number>()
  for (const l of seen) {
    if (l.text === 'login failed') failed.set(l.from, (failed.get(l.from) ?? 0) + 1)
    if (l.text.startsWith('probe')) probes.set(l.from, (probes.get(l.from) ?? 0) + 1)
  }
  for (const [ip, n] of failed) if (n >= 3 && (probes.get(ip) ?? 0) >= 2) return { ip, n, p: probes.get(ip)! }
  return null
}

export const range = {
  canvas,
  version: 0,
  running: false,
  hot: [false, false, false, false],
  pressed: 0, // time of the last button press, for the 3D button

  attack() {
    range.pressed = performance.now()
    if (range.running) return
    range.running = true
    range.hot = [false, false, false, false]
    lines = CALM.slice(0, 3)
    draw()
    subs.forEach((f) => f('Attack running. The detector is reading the log.'))
    const start = performance.now()
    let i = 0
    const seen: Line[] = []
    const step = () => {
      const l = { ...ATTACK[i++] }
      lines.push(l)
      seen.push(l)
      const found = detect(seen)
      if (found) {
        for (const s of seen) if (s.from === found.ip) { s.bad = true; range.hot[s.box] = true }
        range.running = false
        draw()
        const s = ((performance.now() - start) / 1000).toFixed(1)
        subs.forEach((f) => f(`Caught in ${s} seconds: ${found.p} port probes and ${found.n} failed logins from one address.`))
        return
      }
      draw()
      timer = window.setTimeout(step, 420)
    }
    timer = window.setTimeout(step, 420)
  },

  subscribe(f: (message: string) => void) {
    subs.add(f)
    return () => { subs.delete(f) }
  },
  redraw: draw,
}
draw()
document.fonts.load('700 23px B612').then(draw, () => {})
