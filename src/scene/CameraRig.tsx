import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { heatmap } from '../heatmap'
import { signal } from '../signal'
import { setUI } from '../ui'
import { view } from './pointer'
import { AT } from './layout'

/** Position, look-at point, and how far to slide the picture down (as a share of the window). */
type Pose = { p: number[]; t: number[]; s: number; wide?: boolean; shelf?: number; floor?: number }

/** Looks at one instrument from a given side (dx), height above it (dy) and distance. */
const at = (u: { x: number }, y: number, dx: number, dy: number, dist: number, s = 0): Pose =>
  ({ p: [u.x + dx, y + dy, dist], t: [u.x, y, 0], s })

// One pose per section, in page order.
const WIDE: Pose[] = [
  { p: [0.9, 6.2, 29], t: [4.35, 1.4, 0], s: 0.25, wide: true }, // the whole bench
  at(AT.heat, 1.8, -0.9, 0.7, 10.2),
  at(AT.heat, 1.4, 5.2, 2.8, 9.4),
  at(AT.heat, 3.3, 1.6, 2, 8.6),
  { p: [2.4, 6.4, 29], t: [4.6, 1.4, 0], s: 0.29, wide: true }, // the whole bench again, to break it
  at(AT.fault, 1.3, -1.2, 0.9, 7.6),
  at(AT.range, 1.75, 1.2, 1.1, 9),
  at(AT.path, 1, -0.6, 4, 7.2),
  at(AT.arcade, 1.75, 1.8, 1.5, 9),
  at(AT.cockpit, 1.45, -1.4, 1, 9.6),
  { p: [AT.socket.x - 2, 3.3, 8.8], t: [AT.socket.x - 0.9, 0.8, 0.4], s: 0.04 },
]
const TALL: Pose[] = [
  { p: [-5.6, 3.8, 17], t: [-4.1, 1.4, 0], s: 0.37 },
  at(AT.heat, 1.85, -0.5, 0.75, 17.5, -0.2),
  at(AT.heat, 1.7, 5, 2.9, 16.5, -0.2),
  at(AT.heat, 3.2, 1.6, 3, 14, -0.2),
  { p: [2, 8, 25], t: [4.2, 1.6, 0], s: -0.2 },
  at(AT.fault, 1.3, -1, 1.2, 12, -0.2),
  at(AT.range, 1.75, 1.2, 1.5, 14.5, -0.2),
  at(AT.path, 1, -0.5, 7, 10.5, -0.2),
  at(AT.arcade, 1.8, 2, 2, 14, -0.2),
  at(AT.cockpit, 1.5, -1.5, 1.4, 18, -0.2),
  { p: [AT.socket.x - 2, 4, 16.4], t: [AT.socket.x - 1, 1.75, 0.4], s: -0.2 },
]

/** What has to be visible in the views of the whole bench: the joystick on the left; the last box and the shelf on the right. */
const LEFT = new THREE.Vector3(-8.75, 0, 1), RIGHT = [new THREE.Vector3(22, 0.6, 0.65), new THREE.Vector3(24.5, 5.6, -4.1)], EDGE = 0.965
const tan = Math.tan(THREE.MathUtils.degToRad(15)) // half of the camera's 30 degrees

/** Moves a view of the whole bench sideways and back until both ends fit, whatever the window's shape. */
function fit(pose: Pose, aspect: number): Pose {
  const t = new THREE.Vector3(...pose.t), away = new THREE.Vector3(...pose.p).sub(t)
  const ahead = away.clone().normalize().negate(), side = new THREE.Vector3().crossVectors(ahead, new THREE.Vector3(0, 1, 0)).normalize()
  const v = new THREE.Vector3()
  let far = away.length()
  for (let i = 0; i < 20; i++) {
    const across = (p: THREE.Vector3) => {
      v.copy(p).sub(t).addScaledVector(ahead, far) // from the camera to the point
      return v.dot(side) / (v.dot(ahead) * tan * aspect)
    }
    const l = across(LEFT), r = Math.max(...RIGHT.map(across))
    t.x += ((l + r) / 2) * far * tan * aspect * 0.8
    far *= 1 + ((r - l) / 2 / EDGE - 1) * 0.8
  }
  const p = t.clone().addScaledVector(ahead, -far), up = new THREE.Vector3().crossVectors(side, ahead)
  /** How far down the window a point is, from 0 to 1. */
  const down = (x: number, y: number, z: number) => { v.set(x, y, z).sub(p); return 0.5 - v.dot(up) / (v.dot(ahead) * tan) / 2 }
  return { ...pose, p: p.toArray(), t: t.toArray(), shelf: down(-2, 5.2, -4.2), floor: down(7, -0.6, 4) }
}

/** Scroll position as a number: 0 is the first section, 1 the second, and so on. */
function useScrollStop() {
  const stop = useRef(0)
  const words = useRef(0.5) // where the opening text ends, as a share of the window
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>('[data-stop]')]
    let edges: number[] = [], vh = 1
    const measure = () => {
      vh = window.innerHeight
      edges = els.map((e) => e.getBoundingClientRect().top + window.scrollY)
      const hint = document.querySelector('.hint')
      if (hint) words.current = (hint.getBoundingClientRect().bottom + window.scrollY) / vh
      read()
    }
    const read = () => {
      const line = window.scrollY + vh / 2
      let v = 0
      for (let i = 1; i < els.length; i++) {
        // The camera travels while the border between two sections crosses the window.
        const edge = edges[i]
        v += Math.min(1, Math.max(0, (line - (edge - vh * 0.35)) / (vh * 0.7)))
      }
      stop.current = v
      // The slow drawing mode slows the whole page, so moving on to another section ends it.
      if (Math.round(v) !== Math.round(view.stop) && heatmap.mode === 'repaint') setUI({ mode: 'move' })
      view.stop = v
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(document.body)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', read, { passive: true })
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); window.removeEventListener('scroll', read) }
  }, [])
  return { stop, words }
}

export function CameraRig() {
  const { stop, words } = useScrollStop()
  const now = useRef({ v: -1, x: 0.5, y: 0.5 })
  const { size } = useThree()
  const look = useRef(new THREE.Vector3())
  const wide = useMemo(() => WIDE.map((p) => (p.wide ? fit(p, size.width / size.height) : p)), [size.width, size.height])

  useFrame(({ camera }, dt) => {
    const cam = camera as THREE.PerspectiveCamera
    const n = now.current
    const goal = signal.reduced ? Math.round(stop.current) : stop.current
    n.v = n.v < 0 || signal.reduced ? goal : THREE.MathUtils.damp(n.v, goal, 5.5, dt)
    n.x = THREE.MathUtils.damp(n.x, signal.reduced ? 0.5 : signal.x, 3, dt)
    n.y = THREE.MathUtils.damp(n.y, signal.reduced ? 0.5 : signal.y, 3, dt)

    const aspect = size.width / size.height
    const tall = aspect < 1 || size.width <= 760
    const poses = tall ? TALL : wide
    const i = Math.min(poses.length - 2, Math.floor(n.v))
    const f = THREE.MathUtils.smootherstep(n.v - i, 0, 1)
    const a = poses[i], b = poses[i + 1]
    const mix = (k: 'p' | 't', c: number) => THREE.MathUtils.lerp(a[k][c], b[k][c], f)

    // For the ending the camera steps back and looks up, to show the wall.
    const up = view.stars
    look.current.set(mix('t', 0) + up * (tall ? -0.3 : -0.1), mix('t', 1) + up * (tall ? 2.5 : 2.95), mix('t', 2))
    // Step back on narrow windows so the instruments still fit.
    // Beside a sheet, use the space to the right of it (sheet: 31rem plus the margin).
    const sheet = tall ? 0 : Math.min(0.7, (496 + Math.min(72, Math.max(20, size.width * 0.045))) / size.width)
    const beside = tall ? 0 : THREE.MathUtils.lerp(+!a.wide, +!b.wide, f)
    const open = tall ? Math.max(1, 0.5 / aspect) : 1
    const back = THREE.MathUtils.lerp(open, Math.max(1, 1.03 / (aspect * (1 - sheet))), beside)
    const slide = tall ? 0 : (sheet / 2) * beside
    cam.position.set(
      mix('p', 0) + (n.x - 0.5) * 0.7, mix('p', 1) - (n.y - 0.5) * 0.35, mix('p', 2) + up * (tall ? 9 : 6.5),
    ).sub(look.current).multiplyScalar(back).add(look.current)
    // On phones the opening text can be any length, so the bench starts right below it.
    // On wide windows the shelf stays clear of the text, and the bench sits near the bottom.
    const place = (pose: Pose, k: number) => (tall && k === 0 ? words.current - 0.14
      : pose.wide ? Math.max(pose.s, 0.93 - pose.floor!, k === 0 ? words.current + 0.03 - pose.shelf! : 0) : pose.s)
    const from = place(a, i), to = place(b, i + 1)
    cam.setViewOffset(size.width, size.height, -slide * size.width, -THREE.MathUtils.lerp(from, to, f) * size.height, size.width, size.height)
    cam.lookAt(look.current)
  }, -1)
  return null
}
