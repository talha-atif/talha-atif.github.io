import { signal } from '../signal'
import { sound } from '../sound'

/** A tiny runner. By default a one-line rule plays it; visitors can take over. */
const W = 320, H = 260, GROUND = 208, PX = 58, S = 24
const canvas = document.createElement('canvas')
canvas.width = W
canvas.height = H
const ctx = canvas.getContext('2d')!

let y = 0, vy = 0, dist = 0, crash = 0
let blocks = [{ x: 260, w: 18, h: 30 }, { x: 460, w: 26, h: 26 }]
const G = 1500, JUMP = 520
const speed = () => 150 + Math.min(130, dist * 0.9)

function reset() {
  y = vy = dist = crash = 0
  blocks = [{ x: 320, w: 18, h: 30 }, { x: 540, w: 26, h: 26 }]
}

export const arcade = {
  canvas,
  human: false,
  version: 0,
  best: 0,

  take(human: boolean) { arcade.human = human; reset(); draw() },
  jump() {
    if (crash) { if (crash > 0.5) reset(); return }
    if (y === 0 && vy === 0) {
      vy = JUMP
      if (arcade.human) sound.jump()
    }
  },

  /** Moves on in small steps, so the game keeps its speed when the page draws fewer frames. */
  step(ms: number) {
    if (!arcade.human && (signal.paused || signal.reduced)) return
    const steps = Math.max(1, Math.ceil(ms / 17))
    for (let i = 0; i < steps; i++) move(ms / steps / 1000)
    draw()
  },
}

function move(dt: number) {
  if (crash) {
    crash += dt
    if (!arcade.human && crash > 1.2) reset()
    return
  }
  const v = speed()
  dist += v * dt * 0.05
  if (y > 0 || vy > 0) {
    y += vy * dt
    vy -= G * dt
    if (y <= 0) { y = 0; vy = 0 }
  }
  for (const b of blocks) b.x -= v * dt
  if (blocks[0].x + blocks[0].w < -10) {
    blocks.shift()
    const last = blocks[blocks.length - 1]
    blocks.push({ x: last.x + v * (0.95 + Math.random() * 0.8), w: 14 + Math.random() * 18, h: 20 + Math.random() * 20 })
  }
  const next = blocks.find((b) => b.x + b.w > PX)
  if (next) {
    // The rule: jump when the next block is about a quarter of a second away.
    if (!arcade.human && y === 0 && next.x - (PX + S) < v * 0.13) vy = JUMP
    if (next.x < PX + S - 4 && next.x + next.w > PX + 4 && y < next.h - 3) {
      crash = 0.001
      if (arcade.human) { arcade.best = Math.max(arcade.best, Math.floor(dist)); sound.crash() }
    }
  }
}

function draw() {
  ctx.fillStyle = '#2b1b2e'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#5a4460'
  for (let i = 0; i < 9; i++) ctx.fillRect((((i * 44 - dist * 8) % 396) + 396) % 396 - 40, 60 + ((i * 37) % 70), 16, 4)
  ctx.fillStyle = '#f1f4ea'
  ctx.fillRect(0, GROUND, W, 4)
  for (const b of blocks) ctx.fillRect(b.x, GROUND - b.h, b.w, b.h)
  ctx.fillStyle = crash ? '#ff6a52' : '#f2b705'
  ctx.fillRect(PX, GROUND - S - y, S, S)
  ctx.fillStyle = '#2b1b2e'
  ctx.fillRect(PX + 14, GROUND - S - y + 6, 5, 5)
  ctx.font = '700 22px B612, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#f1f4ea'
  ctx.fillText(String(Math.floor(dist)), 14, 24)
  ctx.textAlign = 'right'
  ctx.fillText(arcade.human ? 'You' : 'Computer', W - 14, 24)
  if (crash && arcade.human) {
    ctx.textAlign = 'center'
    ctx.fillText('Jump to go again', W / 2, 108)
  }
  ctx.textAlign = 'left'
  arcade.version++
}
draw()
