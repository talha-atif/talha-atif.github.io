/**
 * A small rebuild of a real problem: a live heat map whose cost grew with its history.
 *
 *  repaint: every update draws every cell on screen again. Simple, and it chokes.
 *  move:    old lines are kept as pixels and moved down by one. Only the new line is drawn.
 *
 * Both modes do their work for real, and `cost` is a real measurement.
 * The raw strengths stay in memory, because changing the range has to recolor old lines too.
 */
export type Mode = 'repaint' | 'move'
export const COLS = 260
export const ROWS = 220

const canvas = document.createElement('canvas')
canvas.width = COLS
canvas.height = ROWS
const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!
const lines: Uint8Array[] = [] // newest first
const image = ctx.createImageData(COLS, ROWS)
const css: string[] = []
const rgb = new Uint8ClampedArray(256 * 3)

const STOPS = [
  [0, 43, 27, 46], [0.35, 92, 45, 82], [0.62, 158, 78, 98], [0.82, 226, 138, 62], [1, 255, 208, 60],
]

function buildRamp(low: number, high: number) {
  for (let i = 0; i < 256; i++) {
    const t = Math.min(1, Math.max(0, (i / 255 - low) / Math.max(0.02, high - low)))
    let s = 0
    while (s < STOPS.length - 2 && t > STOPS[s + 1][0]) s++
    const a = STOPS[s], b = STOPS[s + 1]
    const k = (t - a[0]) / (b[0] - a[0])
    for (let c = 0; c < 3; c++) rgb[i * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * k
    css[i] = `rgb(${rgb[i * 3]},${rgb[i * 3 + 1]},${rgb[i * 3 + 2]})`
  }
}

function paintLine(row: number) {
  const line = lines[row]
  for (let x = 0; x < COLS; x++) {
    ctx.fillStyle = css[line[x]]
    ctx.fillRect(x, row, 1, 1)
  }
}

let noise = 7
const rand = () => ((noise = (noise * 16807) % 2147483647) / 2147483647)
let nextAllowed = 0

export const heatmap = {
  canvas,
  mode: 'move' as Mode,
  low: 0.12,
  high: 0.9,
  cost: 0,
  version: 0,

  push(x: number, y: number) {
    const now = performance.now()
    // Leave the browser as much time as the last update took, so the page stays usable.
    if (heatmap.mode === 'repaint' && now < nextAllowed) return

    const line = lines.length >= ROWS ? lines.pop()! : new Uint8Array(COLS)
    const n = heatmap.version
    const width = 0.012 + (1 - y) * 0.03
    for (let i = 0; i < COLS; i++) {
      const u = i / COLS
      const d = (u - x) / width
      const echo = (u - (0.18 + x * 0.32)) / 0.012
      const steady = (u - 0.86) / 0.006
      const v =
        0.13 * rand() + 0.07 * rand() + 0.05 * Math.sin(u * 19 + n / 60) +
        0.85 * Math.exp(-d * d) + 0.32 * Math.exp(-echo * echo) +
        0.3 * Math.exp(-steady * steady) * (n % 46 < 30 ? 1 : 0.2)
      line[i] = Math.max(0, Math.min(255, v * 255))
    }
    lines.unshift(line)

    const start = performance.now()
    if (heatmap.mode === 'repaint') {
      for (let r = 0; r < lines.length; r++) paintLine(r)
    } else {
      ctx.drawImage(canvas, 0, 1)
      paintLine(0)
    }
    ctx.getImageData(0, 0, 1, 1) // make the browser finish drawing, so the timing is honest
    const cost = performance.now() - start
    heatmap.cost += (cost - heatmap.cost) * 0.25
    nextAllowed = performance.now() + cost
    heatmap.version++
  },

  setMode(mode: Mode) {
    heatmap.mode = mode
    heatmap.cost = 0
  },

  setRange(low: number, high: number) {
    heatmap.low = low
    heatmap.high = high
    buildRamp(low, high)
    const px = image.data
    for (let r = 0, p = 0; r < ROWS; r++) {
      const line = lines[r]
      for (let x = 0; x < COLS; x++, p += 4) {
        const v = line ? line[x] * 3 : 0
        px[p] = rgb[v]; px[p + 1] = rgb[v + 1]; px[p + 2] = rgb[v + 2]; px[p + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
    heatmap.version++
  },
}
heatmap.setRange(heatmap.low, heatmap.high)
