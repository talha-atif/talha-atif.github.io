/* What hangs on the wall and stands on the shelf: a clock that also sets the light, and a few quiet things. */
import { useFrame, useThree, type ThreeElements, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { clock } from '../clock'
import { signal } from '../signal'
import { useUI } from '../ui'
import { C, holdPage, mat, Print } from './parts'
import { hover, onSheet, setCursor } from './pointer'
import { SHELF, WALL } from './Room'

function drawing(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas')
  cv.width = w; cv.height = h
  draw(cv.getContext('2d')!)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 })
}

const face = () => drawing(512, 512, (g) => {
  g.fillStyle = '#eef1e4'
  g.fillRect(0, 0, 512, 512)
  g.translate(256, 256)
  g.strokeStyle = g.fillStyle = C.ink
  for (let i = 0; i < 60; i++) {
    g.save()
    g.rotate((i * Math.PI) / 30)
    g.lineWidth = i % 5 ? 3 : 9
    g.beginPath(); g.moveTo(0, -236); g.lineTo(0, i % 5 ? -224 : -206); g.stroke()
    g.restore()
  }
  g.font = '700 50px B612, sans-serif'
  g.textAlign = 'center'; g.textBaseline = 'middle'
  for (let i = 1; i <= 12; i++) g.fillText(String(i), Math.sin((i * Math.PI) / 6) * 170, -Math.cos((i * Math.PI) / 6) * 170 + 4)
})

const R = 1.15
const hand = (w: number, up: number, down: number) => new THREE.BoxGeometry(w, up + down, 0.03).translate(0, (up - down) / 2, 0)
const hourHand = hand(0.11, 0.56, 0.12), minuteHand = hand(0.07, 0.86, 0.14), secondHand = hand(0.025, 0.9, 0.24)

function Clock(props: ThreeElements['group']) {
  const { camera, gl } = useThree()
  const all = useRef<THREE.Group>(null)
  const hour = useRef<THREE.Group>(null), minute = useRef<THREE.Group>(null), second = useRef<THREE.Group>(null)
  const dial = useMemo(face, [])
  const over = useMemo(() => hover('grab'), [])
  const stop = useRef<() => void>(undefined)
  useEffect(() => () => stop.current?.(), [])

  useFrame((_, dt) => {
    clock.step(Math.min(dt, 0.05), signal.reduced)
    const h = clock.now()
    hour.current!.rotation.z = (-h / 12) * Math.PI * 2
    minute.current!.rotation.z = -(h % 1) * Math.PI * 2
    second.current!.visible = clock.set === null
    second.current!.rotation.z = (-new Date().getSeconds() / 60) * Math.PI * 2
  }, -3)

  // Go around the face once for twelve hours.
  const grab = (e: ThreeEvent<PointerEvent>) => {
    if (onSheet(e) || e.nativeEvent.button > 0) return
    e.stopPropagation()
    stop.current?.()
    const box = gl.domElement.getBoundingClientRect(), id = e.nativeEvent.pointerId
    const v = all.current!.getWorldPosition(new THREE.Vector3()).project(camera)
    const cx = box.left + ((v.x + 1) / 2) * box.width, cy = box.top + ((1 - v.y) / 2) * box.height
    const angle = (p: PointerEvent) => Math.atan2(p.clientY - cy, p.clientX - cx)
    let last = angle(e.nativeEvent)
    const move = (m: PointerEvent) => {
      if (m.pointerId !== id) return
      if (Math.hypot(m.clientX - cx, m.clientY - cy) < 6) return // no direction this close to the middle
      const next = angle(m)
      let d = next - last
      if (d > Math.PI) d -= Math.PI * 2
      if (d < -Math.PI) d += Math.PI * 2
      last = next
      clock.turn((d / (Math.PI * 2)) * 12)
    }
    const end = (m?: PointerEvent) => {
      if (m && m.pointerId !== id) return
      clock.release()
      holdPage(false)
      setCursor(all, null)
      document.body.style.userSelect = ''
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      stop.current = undefined
    }
    stop.current = () => end()
    clock.grab()
    holdPage(true)
    setCursor(all, 'grabbing')
    document.body.style.userSelect = 'none'
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  return (
    <group ref={all} {...props} {...over} onPointerDown={grab} onClick={(e) => { if (!onSheet(e)) e.stopPropagation() }}>
      <mesh rotation-x={Math.PI / 2} position-z={0.1} material={mat.body} castShadow><cylinderGeometry args={[R + 0.12, R + 0.12, 0.2, 72]} /></mesh>
      <mesh position-z={0.2} material={mat.body} castShadow><torusGeometry args={[R + 0.06, 0.07, 14, 72]} /></mesh>
      <mesh position-z={0.205} material={dial} receiveShadow><circleGeometry args={[R, 72]} /></mesh>
      <group ref={hour} position-z={0.235}><mesh geometry={hourHand} material={mat.ink} castShadow /></group>
      <group ref={minute} position-z={0.265}><mesh geometry={minuteHand} material={mat.ink} castShadow /></group>
      <group ref={second} position-z={0.29}><mesh geometry={secondHand} material={mat.casing} /></group>
      <mesh rotation-x={Math.PI / 2} position-z={0.29} material={mat.ink}><cylinderGeometry args={[0.07, 0.07, 0.05, 24]} /></mesh>
    </group>
  )
}

/** A pencil line that is not quite straight. */
function pencil(g: CanvasRenderingContext2D, seed: number) {
  let s = seed
  const off = () => (((s = (s * 16807) % 2147483647) / 2147483647) - 0.5) * 3.5
  g.strokeStyle = '#6d6470'; g.lineCap = g.lineJoin = 'round'
  return (pts: number[][], w = 3) => {
    for (let pass = 0; pass < 2; pass++) {
      g.lineWidth = w * (pass ? 0.6 : 1); g.globalAlpha = pass ? 0.45 : 0.9
      g.beginPath()
      pts.forEach(([x, y]) => g.lineTo(x + off(), y + off()))
      g.stroke()
    }
    g.globalAlpha = 1
  }
}
const box = (x: number, y: number, w: number, h: number) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]
const ring = (x: number, y: number, r: number) => Array.from({ length: 22 }, (_, i) => [x + Math.cos(i / 3.4) * r, y + Math.sin(i / 3.4) * r])

/** The heat map before it was built. */
const sketch = () => drawing(420, 340, (g) => {
  g.fillStyle = '#e9e6d6'; g.fillRect(0, 0, 420, 340)
  const line = pencil(g, 31)
  line(box(48, 52, 324, 230), 4); line(box(70, 74, 206, 186))
  line(ring(324, 108, 20)); line(ring(324, 172, 20)); line(box(312, 214, 24, 40))
  line(Array.from({ length: 24 }, (_, i) => [172 + Math.sin(i / 3.1) * 52 + Math.sin(i / 1.3) * 12, 80 + i * 7.6]), 4)
  for (let i = 0; i < 5; i++) line([[82, 104 + i * 32], [264, 104 + i * 32]], 1)
  line([[172, 24], [172, 44]]); line([[166, 37], [172, 46], [179, 37]])
})
/** An invented circuit: corner x, y, how wide the corner is, and which side its number goes. */
const CORNERS: [number, number, number, number, number][] = [
  [756, 552, 26, 28, 14], [776, 440, 40, 34, 4], [664, 462, 34, 6, 32], [452, 420, 15, -26, 24],
  [446, 372, 15, -26, -12], [660, 356, 42, 4, 32], [706, 290, 26, 32, 10], [664, 236, 26, -30, 6],
  [762, 176, 36, 34, 10], [728, 74, 60, 26, -22], [300, 104, 13, 6, -30], [286, 146, 13, 30, 14],
  [212, 122, 24, 0, -32], [84, 196, 44, -20, -26], [122, 296, 40, -34, 12], [330, 244, 28, 26, -18],
  [352, 352, 30, 32, 8], [196, 400, 34, 6, -32], [92, 426, 30, -28, -16], [116, 552, 34, -30, 16],
]
const circuit = () => drawing(840, 640, (g) => {
  g.fillStyle = '#e9e6d6'; g.fillRect(0, 0, 840, 640)
  const lap = () => {
    g.beginPath()
    g.moveTo(430, 552)
    CORNERS.forEach(([x, y, r], i) => { const n = CORNERS[(i + 1) % CORNERS.length]; g.arcTo(x, y, i === CORNERS.length - 1 ? 430 : n[0], n[1], r) })
    g.closePath()
  }
  g.lineJoin = g.lineCap = 'round'
  // Pit lane, inside the main straight
  g.strokeStyle = '#7e9478'; g.lineWidth = 5
  g.beginPath(); g.moveTo(190, 545); g.lineTo(236, 520); g.lineTo(622, 520); g.lineTo(680, 545); g.stroke()
  g.fillStyle = '#7e9478'; g.fillRect(280, 492, 290, 16)
  g.strokeStyle = '#c3c8b4'; g.lineWidth = 28; lap(); g.stroke() // run-off
  g.strokeStyle = C.ink; g.lineWidth = 16; lap(); g.stroke()
  // Start line, and an arrow for the direction
  g.fillStyle = '#e9e6d6'; g.fillRect(404, 542, 6, 20)
  g.fillStyle = C.ink; g.fillRect(404, 568, 6, 20)
  g.beginPath(); g.moveTo(476, 588); g.lineTo(446, 576); g.lineTo(446, 600); g.fill()
  g.fillRect(422, 584, 26, 8)
  g.font = '700 20px B612, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
  CORNERS.forEach(([x, y, , dx, dy], i) => g.fillText(String(i + 1), x + dx, y + dy))
})

function Picture({ w, h, paper, ...rest }: ThreeElements['group'] & { w: number; h: number; paper: THREE.Material }) {
  return (
    <group {...rest}>
      <mesh material={mat.dark} castShadow><boxGeometry args={[w + 0.12, h + 0.12, 0.07]} /></mesh>
      <mesh material={paper} position-z={0.037}><planeGeometry args={[w, h]} /></mesh>
    </group>
  )
}

const pawn = new THREE.LatheGeometry([[0, 0], [0.13, 0], [0.13, 0.05], [0.1, 0.08], [0.055, 0.14], [0.042, 0.25], [0.085, 0.27], [0.045, 0.3], [0.075, 0.34], [0.085, 0.385], [0.07, 0.43], [0.035, 0.455], [0, 0.46]].map(([x, y]) => new THREE.Vector2(x, y)), 28)

export function Wall() {
  const { size } = useThree()
  const { dark } = useUI()
  // Same rule as the camera: on phones the clock hangs where a phone gets to see it.
  const tall = size.width / size.height < 1 || size.width <= 760
  const papers = useMemo(() => ({ sketch: sketch(), circuit: circuit() }), [])
  const top = SHELF + 0.07
  return (
    <>
      <group position={tall ? [22.1, 3.72, WALL] : [14.7, 7.85, WALL]} scale={tall ? 0.56 : 1}>
        <Clock />
        <Print text="Turn the hands" color={dark ? '#ffffff' : C.ink} size={tall ? 0.36 : 0.27} position={tall ? [-2.7, 0, 0.02] : [0, -1.62, 0.02]} />
      </group>
      <Picture w={1.05} h={0.85} paper={papers.sketch} position={[11.2, top + 0.47, WALL + 0.16]} rotation-x={-0.12} />
      <mesh geometry={pawn} material={mat.body} position={[12.25, top, WALL + 0.17]} castShadow />
      <mesh geometry={pawn} material={mat.label} position={[12.62, top, WALL + 0.19]} castShadow />
      {[[0.16, 0.86, 'casing'], [0.12, 0.74, 'label'], [0.2, 0.92, 'body'], [0.14, 0.8, 'dark']].map(([w, h, m], i, all) => {
        const x = all.slice(0, i).reduce((s, b) => s + (b[0] as number) + 0.012, 0)
        const last = i === 3
        return (
          <mesh key={i} material={mat[m as 'casing']} castShadow position={[19.0 + x + (w as number) / 2 + (last ? 0.14 : 0), top + (h as number) / 2 - (last ? 0.012 : 0), WALL + 0.17]} rotation-z={last ? 0.26 : 0}>
            <boxGeometry args={[w as number, h as number, 0.3]} />
          </mesh>
        )
      })}
      <Picture w={1.15} h={0.88} paper={papers.circuit} position={[23.8, top + 0.49, WALL + 0.16]} rotation-x={-0.12} />
    </>
  )
}
