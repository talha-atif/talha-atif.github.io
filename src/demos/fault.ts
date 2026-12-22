import { signal } from '../signal'

/**
 * Marks jumps in the signal that are far outside its own recent behavior:
 * a step counts as a fault when it is `k` standard deviations above the average step.
 */
const W = 420, H = 300
const canvas = document.createElement('canvas')
canvas.width = W
canvas.height = H
const ctx = canvas.getContext('2d')!

export const fault = {
  canvas,
  sensitivity: 3, // 1 to 5
  count: 0,
  alarm: false,
  version: 0,

  inject() {
    signal.spike = signal.x > 0.5 ? -0.4 : 0.4
    signal.poke()
  },

  update() {
    const tr = signal.trace, n = tr.length, k = 6 - fault.sensitivity
    let mean = 0, sq = 0
    for (let i = 1; i < n; i++) {
      const g = Math.abs(tr[i - 1] - tr[i])
      mean += g
      sq += g * g
    }
    mean /= n - 1
    const limit = mean + k * Math.sqrt(Math.max(0, sq / (n - 1) - mean * mean)) + 0.012

    ctx.fillStyle = '#2b1b2e'
    ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = '#5a4460'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    for (let y = 50; y < H; y += 50) { ctx.moveTo(0, y); ctx.lineTo(W, y) }
    ctx.stroke()

    const px = (i: number) => W - 14 - (i * (W - 28)) / (n - 1)
    const py = (v: number) => H - 30 - Math.min(1.05, Math.max(-0.05, v)) * (H - 60)
    ctx.strokeStyle = '#f2b705'
    ctx.lineWidth = 5
    ctx.lineJoin = 'round'
    ctx.beginPath()
    for (let i = 0; i < n; i++) ctx.lineTo(px(i), py(tr[i]))
    ctx.stroke()

    ctx.strokeStyle = '#ff6a52'
    fault.count = 0
    fault.alarm = false
    let hit = -99
    for (let i = 1; i < n; i++) {
      if (Math.abs(tr[i - 1] - tr[i]) > limit && i - hit > 9) {
        hit = i
        fault.count++
        if (i < 40) fault.alarm = true
        ctx.beginPath()
        ctx.arc(px(i), py(tr[i]), 13, 0, 7)
        ctx.stroke()
      }
    }
    fault.version++
  },
}
