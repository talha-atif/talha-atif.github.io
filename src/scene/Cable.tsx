import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { bit, useBit } from '../demos/bit'
import { signal } from '../signal'
import { sound } from '../sound'
import { getUI, setUI, useUI } from '../ui'
import { AT } from './layout'
import { Case, Jack, Print, mat, C } from './parts'
import { goTo, hover, onSheet, view } from './pointer'

type V = [number, number, number]
type Unit = (typeof AT)[keyof typeof AT]
const toContact = goTo(10)
const Y = 0.32
const out = (u: Unit): V => [u.x + u.w / 2 - 0.34, Y, u.d / 2]
const inn = (u: Unit): V => [u.x - u.w / 2 + 0.34, Y, u.d / 2]

/** Yellow cable with short pulses running along it. Faster input means brighter pulses. */
function useCableMaterial(live: () => boolean) {
  const time = useRef({ value: 0 })
  const level = useRef({ value: 0 })
  useFrame((_, dt) => {
    if (!signal.paused && !signal.reduced) time.current.value += Math.min(dt, 0.1)
    level.current.value = live() ? 0.25 + signal.speed * 0.75 : 0
  })
  return useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: C.cable, roughness: 0.48 })
    m.defines = { USE_UV: '' }
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = time.current
      s.uniforms.uLevel = level.current
      s.fragmentShader = 'uniform float uTime;\nuniform float uLevel;\n' + s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `float p = fract(vUv.x - uTime * 0.7);
         totalEmissiveRadiance += vec3(1.0, 0.86, 0.45) * smoothstep(0.86, 0.95, p) * smoothstep(1.0, 0.97, p) * uLevel;`,
      )
    }
    return m
  }, [])
}

/** Shape of a cable: t = 1 is plugged in, t = 0 is lying loose in front of its socket. */
function route(p: V, q: V, t: number) {
  const mid = (p[0] + q[0]) / 2, z = Math.max(p[2], q[2])
  const lift = Math.sin(t * Math.PI) * 0.3
  const mix = (a: V, b: V, up = 0) => new THREE.Vector3(
    b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t + up, b[2] + (a[2] - b[2]) * t,
  )
  const yaw = (1 - t) * -0.9
  const plug = mix(q, [q[0] + 0.08, 0.11, q[2] + 0.95], lift)
  const back = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(p[0], Y, p[2] + 0.25), new THREE.Vector3(p[0], Y - 0.02, p[2] + 0.5),
    mix([p[0] + 0.12, 0.07, z + 0.85], [p[0] + 0.02, 0.07, z + 0.95]),
    mix([mid, 0.07, z + 1.02], [mid - 0.12, 0.07, z + 1.42]),
    mix([q[0] - 0.12, 0.07, z + 0.8], [q[0] - 0.42, 0.07, q[2] + 1.36], lift * 0.5),
    plug.clone().addScaledVector(back, 0.5), plug.clone().addScaledVector(back, 0.25),
  ], false, 'centripetal')
  return {
    plug, yaw,
    geometry: new THREE.TubeGeometry(curve, 90, 0.07, 14),
    grip: new THREE.TubeGeometry(curve, 30, 0.16, 6), // slightly fatter and invisible, for clicking
  }
}

function Run({ a, b, into }: { a: Unit; b: Unit; into: number }) {
  const p = out(a), q = inn(b)
  const { active } = useBit()
  const material = useCableMaterial(() => bit.live(into))
  const first = useMemo(() => route(p, q, 1), [])
  const mesh = useRef<THREE.Mesh>(null)
  const hit = useRef<THREE.Mesh>(null)
  const grip = useRef(first.grip)
  const over = useMemo(() => hover(), [])
  const plug = useRef<THREE.Group>(null)
  const k = useRef(1)
  useFrame((_, dt) => {
    const goal = bit.cut[into] ? 0 : 1
    if (k.current === goal) return
    let t = signal.reduced ? goal : THREE.MathUtils.damp(k.current, goal, 11, dt)
    if (Math.abs(t - goal) < 0.003) t = goal
    k.current = t
    const r = route(p, q, t)
    mesh.current!.geometry.dispose()
    mesh.current!.geometry = r.geometry
    grip.current.dispose()
    grip.current = r.grip
    if (hit.current) hit.current.geometry = r.grip
    plug.current!.position.copy(r.plug)
    plug.current!.rotation.y = r.yaw
  })
  return (
    <>
      <mesh ref={mesh} geometry={first.geometry} material={material} castShadow frustumCulled={false} />
      <Jack position={p} />
      <mesh position={[q[0], q[1], q[2] + 0.03]} rotation-x={Math.PI / 2} material={mat.steel} castShadow><cylinderGeometry args={[0.14, 0.14, 0.08, 6]} /></mesh>
      <mesh position={[q[0], q[1], q[2] + 0.072]} material={mat.rubber}><circleGeometry args={[0.075, 24]} /></mesh>
      <group ref={plug} position={q}>
        <mesh rotation-x={Math.PI / 2} position-z={0.2} material={mat.rubber} castShadow><cylinderGeometry args={[0.075, 0.1, 0.3, 24]} /></mesh>
        <mesh rotation-x={Math.PI / 2} position-z={0.04} material={mat.steel}><cylinderGeometry args={[0.05, 0.05, 0.12, 16]} /></mesh>
      </group>
      {/* Never drawn, only there to be clicked, and only while the bench can be broken. */}
      <mesh
        ref={hit} geometry={grip.current} visible={false} userData={{ clickOnly: true }}
        {...(active ? {
          ...over,
          onClick: (e: ThreeEvent<MouseEvent>) => { if (onSheet(e)) return; e.stopPropagation(); bit.toggle('cut', into) },
        } : {})}
      />
    </>
  )
}

/** At the end of the bench a click plugs the last cable in or out. From anywhere else it travels there first. */
const join = {
  ...hover(),
  onClick: (e: ThreeEvent<MouseEvent>) => {
    if (onSheet(e) || e.delta > 5) return
    if (Math.round(view.stop) !== 10) { toContact.onClick(e); return }
    e.stopPropagation()
    setUI({ joined: !getUI().joined })
  },
}

/** The last cable is loose until someone plugs it in or reaches for the email link. */
function LooseEnd({ material }: { material: THREE.Material }) {
  const { plugged, joined } = useUI()
  const plug = useRef<THREE.Group>(null)
  const mesh = useRef<THREE.Mesh>(null)
  const k = useRef(-1)
  const p = out(AT.cockpit), q = inn(AT.socket)
  const lamp = useRef<THREE.MeshStandardMaterial>(null), ring = useRef<THREE.MeshStandardMaterial>(null)
  // While it is loose and in view, the plug reaches for its socket now and then, and the socket glows.
  const heard = useRef(false) // reaching for the email also moves the plug, but silently
  const wait = useRef(0), shown = useRef(-1)
  useFrame((_, dt) => {
    const goal = plugged || joined ? 1 : 0
    let t = k.current < 0 || signal.reduced ? goal : THREE.MathUtils.damp(k.current, goal, 9, dt)
    if (Math.abs(t - goal) < 0.002) t = goal
    if (k.current >= 0 && k.current < 0.9 && t >= 0.9 && joined) { sound.plugIn(); sound.stars(); heard.current = true }
    if (heard.current && k.current === 1 && t < 1) { sound.plugOut(); heard.current = false }
    k.current = t
    const calling = goal === 0 && view.stop > 9.8 && !signal.paused
    wait.current = calling ? wait.current + Math.min(dt, 0.05) : 0
    const beat = Math.max(0, wait.current - 1.5) % 4.5 // a first time soon after arriving, then every 4.5 seconds
    const reach = calling && wait.current > 1.5 && beat < 1.5 ? Math.sin((beat / 1.5) * Math.PI) ** 2 : 0
    ring.current!.emissiveIntensity = calling ? (signal.reduced ? 0.7 : reach * 1.3) : 0
    lamp.current!.emissiveIntensity = t > 0.9 ? 0.9 : signal.reduced ? 0 : reach * 0.45
    if (!signal.reduced) t += reach * 0.13 * (1 - t)
    if (shown.current === t) return // nothing moved
    shown.current = t
    const lift = Math.sin(t * Math.PI) * 0.35
    const pos = new THREE.Vector3(q[0] - 0.75 * (1 - t), 0.12 + (Y - 0.12) * t + lift, q[2] + 1.35 * (1 - t))
    const yaw = (1 - t) * -0.75
    plug.current!.position.copy(pos)
    plug.current!.rotation.y = yaw
    const back = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))
    const tail = pos.clone().addScaledVector(back, 0.3)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(p[0], Y, p[2] + 0.25), new THREE.Vector3(p[0], Y - 0.02, p[2] + 0.5),
      new THREE.Vector3(p[0] + 0.25, 0.07, p[2] + 1.1), new THREE.Vector3((p[0] + pos.x) / 2, 0.07, p[2] + 1.75),
      tail.clone().addScaledVector(back, 0.45).setY(0.08 + lift * 0.5), tail,
    ], false, 'centripetal')
    mesh.current!.geometry.dispose()
    mesh.current!.geometry = new THREE.TubeGeometry(curve, 80, 0.07, 14)
  })
  const { w, h, d, x } = AT.socket
  return (
    <>
      <mesh ref={mesh} material={material} castShadow frustumCulled={false} />
      <Jack position={p} />
      <group ref={plug} {...join}>
        <mesh visible={false} userData={{ clickOnly: true }} position-z={0.35}><sphereGeometry args={[0.5, 10, 8]} /></mesh>
        <mesh rotation-x={Math.PI / 2} position-z={0.18} material={mat.rubber} castShadow><cylinderGeometry args={[0.1, 0.13, 0.34, 24]} /></mesh>
        <mesh rotation-x={Math.PI / 2} position-z={-0.06} material={mat.steel} castShadow><cylinderGeometry args={[0.06, 0.06, 0.2, 20]} /></mesh>
      </group>
      <Case w={w} h={h} d={d} position-x={x} {...join}>
        <Print text="You" position={[0, 0.25, 0.012]} size={0.34} />
        <mesh position={[-w / 2 + 0.34, Y - 0.1 - h / 2, 0.02]} rotation-x={Math.PI / 2} material={mat.steel}><cylinderGeometry args={[0.15, 0.15, 0.06, 6]} /></mesh>
        <mesh position={[-w / 2 + 0.34, Y - 0.1 - h / 2, 0.03]}>
          <torusGeometry args={[0.185, 0.022, 12, 40]} />
          <meshStandardMaterial ref={ring} color="#7e9478" emissive={C.cable} emissiveIntensity={0} roughness={0.4} />
        </mesh>
        <mesh position={[-w / 2 + 0.34, Y - 0.1 - h / 2, 0.055]} material={mat.rubber}><circleGeometry args={[0.075, 24]} /></mesh>
        <mesh position={[w / 2 - 0.4, Y - 0.1 - h / 2, 0.02]}>
          <sphereGeometry args={[0.1, 24, 16]} />
          <meshStandardMaterial ref={lamp} color="#a98a35" emissive={C.cable} emissiveIntensity={0} roughness={0.3} />
        </mesh>
      </Case>
    </>
  )
}

const CHAIN: Unit[] = [AT.input, AT.heat, AT.fault, AT.range, AT.path, AT.arcade, AT.cockpit]
// Status lamp of each instrument: offset from its center, foot height, stalk length.
const LAMPS: [number, number, number, number][] = [
  [0.88, 1.02, -0.72, 0.5], [1.9, 3.58, -0.4, 0.45], [1, 2.38, -0.35, 0.45], [1.45, 2.68, -0.5, 1],
  [1.18, 0.65, -0.85, 1.55], [0.75, 3.38, -0.35, 0.45], [0.42, 0.65, -0.6, 2.2],
]

/** Lights up red once the test (or the monitor) reports a problem. */
function StatusLamp({ i }: { i: number }) {
  const m = useRef<THREE.MeshStandardMaterial>(null)
  useFrame((_, dt) => {
    const s = bit.status[i], bad = s === 'lost' || s === 'cable' || s === 'frozen'
    // Steady for a cause, blinking for "no signal".
    const on = bad && (s !== 'lost' || signal.reduced || Math.sin(performance.now() / 160) > 0) ? 1.5 : 0
    m.current!.emissiveIntensity = THREE.MathUtils.damp(m.current!.emissiveIntensity, on, 22, dt)
  })
  const [dx, y, z, len] = LAMPS[i]
  return (
    <group position={[CHAIN[i].x + dx, y, z]}>
      <mesh position-y={len / 2} material={mat.steel} castShadow><cylinderGeometry args={[0.03, 0.03, len, 12]} /></mesh>
      <mesh position-y={len + 0.1} castShadow>
        <sphereGeometry args={[0.13, 24, 18]} />
        <meshStandardMaterial ref={m} color="#8e3226" emissive={C.fault} emissiveIntensity={0} roughness={0.3} />
      </mesh>
    </group>
  )
}

export function Cables() {
  const last = useCableMaterial(() => bit.live(6))
  return (
    <>
      {CHAIN.slice(1).map((u, i) => <Run key={i} a={CHAIN[i]} b={u} into={i + 1} />)}
      <LooseEnd material={last} />
      {CHAIN.map((u, i) => <StatusLamp key={i} i={i} />)}
    </>
  )
}
