import { RoundedBox } from '@react-three/drei'
import { useFrame, useThree, type ThreeElements, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { bit } from '../demos/bit'
import { hover, onSheet, setCursor } from './pointer'

// Lights that add nothing to a pixel are skipped: the lamp by day, the sun in the shade.
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replaceAll(
  'RE_Direct( directLight,', 'if ( directLight.color.r + directLight.color.g + directLight.color.b > 0.0 ) RE_Direct( directLight,',
)

export const C = {
  top: '#b4c1a9', casing: '#7e9478', dark: '#5f755b', ink: '#2b1b2e', label: '#f1f4ea',
  cable: '#f2b705', fault: '#d6402b', steel: '#b9beb4',
}

const std = (color: string, roughness: number, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness })

// Shared materials: painted metal, printed label, rubber, steel.
export const mat = {
  casing: std(C.casing, 0.55, 0.1),
  dark: std(C.dark, 0.6, 0.1),
  ink: std(C.ink, 0.42, 0.05), // knobs and details
  body: std(C.ink, 0.42, 0.05), // dark enclosures: lighter at night, so they don't vanish
  label: std(C.label, 0.7),
  rubber: std('#211523', 0.9),
  steel: std(C.steel, 0.3, 0.9),
  cable: std(C.cable, 0.5),
  fault: std(C.fault, 0.45),
}

/** The look's colors live in styles.css, so the page and the scene can't drift apart. */
export const cssColor = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
export function setMaterials() {
  mat.body.color.set(cssColor('--body'))
}

const screwGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.03, 20).rotateX(Math.PI / 2)
const slotGeo = new THREE.BoxGeometry(0.08, 0.014, 0.01)

export function Screws({ w, h, z, inset = 0.14 }: { w: number; h: number; z: number; inset?: number }) {
  const at = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
  return at.map(([a, b], i) => (
    <group key={i} position={[a * (w / 2 - inset), b * (h / 2 - inset), z]} rotation-z={0.5 + i * 1.3}>
      <mesh geometry={screwGeo} material={mat.steel} />
      <mesh geometry={slotGeo} material={mat.rubber} position-z={0.013} />
    </group>
  ))
}

type CaseProps = Omit<ThreeElements['group'], 'children'> & {
  w: number; h: number; d: number; paint?: THREE.Material; children?: ReactNode
}
/** An enclosure on rubber feet. Children are placed relative to the center of its front face. */
export function Case({ w, h, d, paint = mat.casing, children, ...rest }: CaseProps) {
  return (
    <group {...rest}>
      <group position-y={h / 2 + 0.1}>
        <RoundedBox args={[w, h, d]} radius={0.09} smoothness={4} material={paint} castShadow receiveShadow />
        <Screws w={w} h={h} z={d / 2 + 0.01} />
        <group position-z={d / 2}>{children}</group>
      </group>
      {[-1, 1].map((s) => (
        <mesh key={s} material={mat.rubber} position={[s * (w / 2 - 0.35), 0.05, 0]} castShadow>
          <boxGeometry args={[0.35, 0.1, d * 0.8]} />
        </mesh>
      ))}
    </group>
  )
}

/** Text printed on a surface. */
export function Print({ text, size = 0.17, color = C.ink, ...rest }: ThreeElements['mesh'] & { text: string; size?: number; color?: string }) {
  const { texture, ratio } = useMemo(() => {
    const cv = document.createElement('canvas')
    const g = cv.getContext('2d')!
    const font = '700 64px B612, sans-serif'
    g.font = font
    cv.width = Math.ceil(g.measureText(text).width) + 16
    cv.height = 88
    g.font = font
    g.fillStyle = color
    g.textBaseline = 'middle'
    g.fillText(text, 8, 46)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return { texture: t, ratio: cv.width / cv.height }
  }, [text, color])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <mesh {...rest}>
      <planeGeometry args={[size * 1.35 * ratio, size * 1.35]} />
      <meshStandardMaterial map={texture} transparent roughness={0.7} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  )
}

/** A glass screen set into a bezel, showing a canvas. */
export function Screen({ w, h, texture, unit, ...rest }: ThreeElements['group'] & { w: number; h: number; texture: THREE.Texture; unit: number }) {
  const blank = useRef<THREE.Group>(null)
  useFrame(() => { blank.current!.visible = bit.dark(unit) })
  return (
    <group {...rest}>
      <RoundedBox args={[w + 0.24, h + 0.24, 0.1]} radius={0.045} smoothness={3} material={mat.rubber} position-z={0.02} castShadow />
      <mesh position-z={0.075}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <group ref={blank} visible={false} position-z={0.08}>
        <mesh><planeGeometry args={[w, h]} /><meshBasicMaterial color="#1a101c" toneMapped={false} /></mesh>
        <Print text="No signal" color="#ff8a75" size={w * 0.1} position-z={0.004} />
      </group>
    </group>
  )
}

const SWEEP = 4.6 // radians between a knob's two ends
let turning = false
/** Call with true while something is being dragged, and with false after. */
export const holdPage = (on: boolean) => { turning = on }
// While a knob is being turned, a finger must not scroll the page.
window.addEventListener('touchmove', (e) => { if (turning) e.preventDefault() }, { passive: false })

/**
 * A knob that turns with the pointer. Grab its edge and go around it, or grab its middle and
 * drag right or up. `value` runs from 0 to 1.
 */
export function Knob({ r = 0.2, value, onTurn, ...rest }: ThreeElements['group'] & {
  r?: number; value: number; onTurn: (value: number) => void
}) {
  const knob = useRef<THREE.Group>(null)
  const { camera, gl } = useThree()
  const latest = useRef({ value, onTurn })
  latest.current = { value, onTurn }
  const stop = useRef<() => void>(undefined)
  const over = useMemo(() => hover('grab'), [])
  useEffect(() => () => stop.current?.(), [])

  const grab = (e: ThreeEvent<PointerEvent>) => {
    if (onSheet(e) || e.nativeEvent.button > 0) return
    e.stopPropagation()
    stop.current?.()
    const box = gl.domElement.getBoundingClientRect()
    const toScreen = (v: THREE.Vector3) => {
      knob.current!.localToWorld(v).project(camera)
      return [box.left + ((v.x + 1) / 2) * box.width, box.top + ((1 - v.y) / 2) * box.height]
    }
    const [cx, cy] = toScreen(new THREE.Vector3(0, 0, 0.26))
    const [ex, ey] = toScreen(new THREE.Vector3(r, 0, 0.26))
    const size = Math.hypot(ex - cx, ey - cy)
    const id = e.nativeEvent.pointerId
    let x = e.nativeEvent.clientX, y = e.nativeEvent.clientY
    const around = Math.hypot(x - cx, y - cy) > size * 0.45
    let now = latest.current.value
    turning = true
    setCursor(knob, 'grabbing')
    document.body.style.userSelect = 'none'

    const move = (m: PointerEvent) => {
      if (m.pointerId !== id) return
      if (around) {
        let d = Math.atan2(m.clientY - cy, m.clientX - cx) - Math.atan2(y - cy, x - cx)
        if (d > Math.PI) d -= Math.PI * 2
        if (d < -Math.PI) d += Math.PI * 2
        now += d / SWEEP
      } else {
        now += (m.clientX - x - (m.clientY - y)) / 180
      }
      x = m.clientX
      y = m.clientY
      // Allow a little overshoot, so turning back past an end does not feel stuck.
      now = Math.min(1.05, Math.max(-0.05, now))
      latest.current.onTurn(Math.min(1, Math.max(0, now)))
    }
    const end = (m?: PointerEvent) => {
      if (m && m.pointerId !== id) return
      turning = false
      setCursor(knob, null)
      document.body.style.userSelect = ''
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      stop.current = undefined
    }
    stop.current = () => end()
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  return (
    <group ref={knob} {...rest} {...over} onPointerDown={grab} onClick={(e) => { if (!onSheet(e)) e.stopPropagation() }}>
      <mesh rotation-x={Math.PI / 2} position-z={0.02} material={mat.steel}>
        <cylinderGeometry args={[r * 1.22, r * 1.22, 0.04, 40]} />
      </mesh>
      <group rotation-z={SWEEP / 2 - value * SWEEP}>
        <mesh rotation-x={Math.PI / 2} position-z={0.14} material={mat.ink} castShadow>
          <cylinderGeometry args={[r * 0.88, r, 0.24, 40]} />
        </mesh>
        <mesh position={[0, r * 0.5, 0.265]} material={mat.label}>
          <boxGeometry args={[0.035, r * 0.7, 0.012]} />
        </mesh>
      </group>
    </group>
  )
}

export function Jack(props: ThreeElements['group']) {
  return (
    <group {...props}>
      <mesh rotation-x={Math.PI / 2} position-z={0.03} material={mat.steel} castShadow>
        <cylinderGeometry args={[0.14, 0.14, 0.08, 6]} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position-z={0.2} material={mat.rubber} castShadow>
        <cylinderGeometry args={[0.075, 0.1, 0.3, 24]} />
      </mesh>
    </group>
  )
}
