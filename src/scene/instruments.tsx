import { RoundedBox } from '@react-three/drei'
import { useFrame, type ThreeElements, type ThreeEvent } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { COLS, ROWS, heatmap } from '../heatmap'
import { arcade } from '../demos/arcade'
import { bit } from '../demos/bit'
import { fault } from '../demos/fault'
import { GX, GY, board } from '../demos/path'
import { BOXES, range } from '../demos/range'
import { sound } from '../sound'
import { signal } from '../signal'
import { getUI, setStrongest, setUI, setWeakest, useUI } from '../ui'
import { C, Case, Knob, Print, Screen, mat } from './parts'
import { goTo, hover, isOverview, onSheet } from './pointer'
import { AT } from './layout'

const damp = THREE.MathUtils.damp

// Clicking an instrument travels to its section. Its own controls keep working.
const go = {
  heat: goTo(1), systems: goTo(3), fault: goTo(5), range: goTo(6), path: goTo(7), arcade: goTo(8), cockpit: goTo(9),
}
const overLever = hover(), overAttack = hover(), overTiles = hover(), overJump = hover()

/** 1. The cursor, as a physical joystick. */
export function InputStick() {
  const stick = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (bit.frozen[0]) return
    const s = stick.current!
    s.rotation.z = damp(s.rotation.z, (0.5 - signal.x) * 0.95, 14, dt)
    s.rotation.x = damp(s.rotation.x, (signal.y - 0.5) * 0.8, 14, dt)
  })
  const { w, h, d, x } = AT.input
  return (
    <Case w={w} h={h} d={d} position-x={x} paint={mat.body} {...go.heat}>
      <Print text="Your cursor" color={C.label} size={0.2} position={[0, 0.1, 0.012]} />
      <group position={[0, h / 2, -d / 2]}>
        <mesh material={mat.steel} position-y={0.02} receiveShadow><cylinderGeometry args={[0.72, 0.76, 0.06, 48]} /></mesh>
        <mesh material={mat.rubber} position-y={0.1} castShadow><cylinderGeometry args={[0.3, 0.6, 0.2, 40]} /></mesh>
        <group ref={stick} position-y={0.12}>
          <mesh material={mat.steel} position-y={0.62} castShadow><cylinderGeometry args={[0.07, 0.09, 1.25, 20]} /></mesh>
          <mesh material={mat.cable} position-y={1.35} castShadow><sphereGeometry args={[0.3, 40, 28]} /></mesh>
        </group>
      </group>
    </Case>
  )
}

/** The documents behind the software, stacked on top of the heat map. */
function Binders({ x, y }: { x: number; y: number }) {
  const all = [
    { text: 'Requirements', cover: mat.dark, ink: C.label, turn: 0.05 },
    { text: 'Design', cover: mat.label, ink: C.ink, turn: -0.09 },
    { text: 'Tests', cover: mat.body, ink: C.label, turn: 0.13 },
  ]
  return all.map((b, i) => (
    <group key={b.text} position={[x, y + 0.17 + i * 0.34, 0]} rotation-y={b.turn}>
      {[-1, 1].map((s) => (
        <mesh key={s} position-y={s * 0.145} material={b.cover} castShadow receiveShadow><boxGeometry args={[1.9, 0.04, 1.3]} /></mesh>
      ))}
      <mesh position-z={0.63} material={b.cover} castShadow><boxGeometry args={[1.9, 0.33, 0.04]} /></mesh>
      <mesh position-z={-0.03} material={mat.label}><boxGeometry args={[1.8, 0.25, 1.2]} /></mesh>
      <Print text={b.text} color={b.ink} size={0.17} position={[0, 0, 0.653]} />
    </group>
  ))
}

/** 2. The heat map. Its switch and knobs are the same controls as the ones on the page. */
export function HeatMapUnit() {
  const { mode, low, high } = useUI()
  const lever = useRef<THREE.Group>(null)
  const seen = useRef(-1)
  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(heatmap.canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.generateMipmaps = false
    t.minFilter = THREE.LinearFilter
    t.magFilter = THREE.NearestFilter
    return t
  }, [])
  useFrame((_, dt) => {
    if (seen.current !== heatmap.version) {
      seen.current = heatmap.version
      texture.needsUpdate = true
    }
    const l = lever.current!
    l.rotation.x = damp(l.rotation.x, mode === 'move' ? 0.55 : -0.55, 26, dt)
  })
  const { w, h, d, x } = AT.heat
  const sh = 2.5
  const px = w / 2 - 0.68
  return (
    <>
    <group {...go.systems}><Binders x={x - 0.75} y={h + 0.1} /></group>
    <Case w={w} h={h} d={d} position-x={x} {...go.heat}>
      <Screen unit={1} w={(sh * COLS) / ROWS} h={sh} texture={texture} position={[-0.52, 0.18, 0]} />
      <Print text="Heat map" position={[-w / 2 + 1.12, -h / 2 + 0.24, 0.012]} size={0.2} />
      <group position-x={px}>
        <Print text="Weakest" position={[0, 1.38, 0.012]} size={0.12} />
        <Knob position={[0, 1.03, 0]} value={low} onTurn={setWeakest} />
        <Print text="Strongest" position={[0, 0.58, 0.012]} size={0.12} />
        <Knob position={[0, 0.23, 0]} value={high} onTurn={setStrongest} />
        <group
          position={[0, -0.68, 0]}
          {...overLever}
          onClick={(e) => { if (onSheet(e)) return; e.stopPropagation(); sound.click(); setUI({ mode: mode === 'move' ? 'repaint' : 'move' }) }}
        >
          <Print text="Repaint" position={[0, 0.5, 0.012]} size={0.12} />
          <Print text="Move" position={[-0.02, -0.46, 0.012]} size={0.12} />
          <RoundedBox args={[0.42, 0.68, 0.06]} radius={0.025} material={mat.label} position-z={0.02} />
          <mesh rotation-x={Math.PI / 2} position-z={0.07} material={mat.steel}><cylinderGeometry args={[0.13, 0.13, 0.08, 6]} /></mesh>
          <group ref={lever} position-z={0.08}>
            <mesh rotation-x={Math.PI / 2} position-z={0.2} material={mat.steel} castShadow><cylinderGeometry args={[0.075, 0.045, 0.42, 20]} /></mesh>
            <mesh position-z={0.42} material={mat.steel}><sphereGeometry args={[0.078, 20, 16]} /></mesh>
          </group>
          <mesh visible={false}><boxGeometry args={[0.9, 1.3, 1]} /></mesh>
        </group>
      </group>
    </Case>
    </>
  )
}

/** Uploads a demo's canvas to the graphics card only when it changed and is near the camera. */
function useDemoTexture(demo: { canvas: HTMLCanvasElement; version: number }, x: number) {
  const seen = useRef(-1)
  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(demo.canvas)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [demo])
  useFrame(({ camera }) => {
    if (seen.current === demo.version || Math.abs(camera.position.x - x) > 16) return
    seen.current = demo.version
    texture.needsUpdate = true
  })
  return texture
}

function Lamp({ on, r = 0.1, ...rest }: ThreeElements['group'] & { on: () => boolean; r?: number }) {
  const m = useRef<THREE.MeshStandardMaterial>(null)
  useFrame((_, dt) => { m.current!.emissiveIntensity = damp(m.current!.emissiveIntensity, on() ? 1.1 : 0, 12, dt) })
  return (
    <group {...rest}>
      <mesh rotation-x={Math.PI / 2} position-z={0.02} material={mat.steel}><cylinderGeometry args={[r * 1.33, r * 1.33, 0.05, 32]} /></mesh>
      <mesh position-z={0.04}>
        <sphereGeometry args={[r, 28, 16]} />
        <meshStandardMaterial ref={m} color="#8e3226" emissive={C.fault} emissiveIntensity={0} roughness={0.25} />
      </mesh>
    </group>
  )
}

/** A chunky push button that sinks when pressed. */
function Push({ at, r = 0.24, paint, ...rest }: ThreeElements['group'] & { at: () => number; r?: number; paint: THREE.Material }) {
  const cap = useRef<THREE.Mesh>(null)
  useFrame((_, dt) => {
    const down = performance.now() - at() < 160
    cap.current!.position.z = damp(cap.current!.position.z, down ? 0.06 : 0.13, 30, dt)
  })
  return (
    <group {...rest}>
      <mesh rotation-x={Math.PI / 2} position-z={0.03} material={mat.steel}><cylinderGeometry args={[r * 1.25, r * 1.3, 0.08, 40]} /></mesh>
      <mesh ref={cap} rotation-x={Math.PI / 2} position-z={0.13} material={paint} castShadow><cylinderGeometry args={[r * 0.94, r, 0.16, 40]} /></mesh>
    </group>
  )
}

/** 3. Marks jumps that are far outside the signal's recent behavior. */
export function FaultFinder() {
  const { w, h, d, x } = AT.fault
  const texture = useDemoTexture(fault, x)
  return (
    <Case w={w} h={h} d={d} position-x={x} paint={mat.label} {...go.fault}>
      <Screen unit={2} w={2.02} h={1.44} texture={texture} position={[0, 0.2, 0]} />
      <Print text="Fault finder" position={[-0.2, -h / 2 + 0.24, 0.012]} size={0.16} />
      <Lamp position={[0.6, -h / 2 + 0.24, 0]} on={() => fault.alarm} />
    </Case>
  )
}

/** 4. The cyber range: four containers on top, their shared log on the screen. */
export function CyberRange() {
  const { w, h, d, x } = AT.range
  const texture = useDemoTexture(range, x)
  return (
    <group position-x={x} {...go.range}>
      <Case w={w} h={h} d={d} paint={mat.body}>
        <Screen unit={3} w={2.86} h={1.475} texture={texture} position={[0, 0.3, 0]} />
        <Print text="Cyber range" color={C.label} position={[-0.35, -h / 2 + 0.34, 0.012]} size={0.19} />
        <group
          position={[0.78, -h / 2 + 0.36, 0]} {...overAttack}
          onClick={(e) => { if (onSheet(e)) return; e.stopPropagation(); range.attack() }}
        >
          <Push at={() => range.pressed} r={0.2} paint={mat.fault} />
        </group>
      </Case>
      {BOXES.map((name, i) => (
        <group key={name} position={[(i - 1.5) * 0.8, h + 0.1 + 0.27, 0.25]}>
          <RoundedBox args={[0.66, 0.54, 0.66]} radius={0.04} material={i % 2 ? mat.casing : mat.label} castShadow receiveShadow />
          <Print text={name} position={[-0.08, -0.1, 0.342]} size={0.14} />
          <Lamp r={0.05} position={[0.2, 0.14, 0.33]} on={() => range.hot[i]} />
        </group>
      ))}
    </group>
  )
}

/** 5. The search board. Point at a square to aim, click one to add or remove a wall. */
export function PathBoard() {
  const tiles = useRef<THREE.InstancedMesh>(null)
  const seen = useRef(-1)
  const tmp = useMemo(() => ({ o: new THREE.Object3D(), c: new THREE.Color() }), [])
  const geo = useMemo(() => new THREE.BoxGeometry(0.235, 1, 0.235).translate(0, 0.5, 0), [])
  const paint = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.6 }), [])
  useFrame(() => {
    if (board.held < 0 && !signal.paused && bit.live(4)) {
      board.aim(Math.min(GY - 1, Math.floor(signal.y * GY)) * GX + Math.min(GX - 1, Math.floor(signal.x * GX)))
    }
    if (seen.current === board.version) return
    seen.current = board.version
    const mesh = tiles.current!
    for (let i = 0; i < GX * GY; i++) {
      const wall = board.walls.has(i), on = board.path.has(i), looked = board.searched.has(i)
      tmp.o.position.set(((i % GX) - (GX - 1) / 2) * 0.255, 0, (Math.floor(i / GX) - (GY - 1) / 2) * 0.255)
      tmp.o.scale.set(1, wall ? 0.3 : on ? 0.12 : 0.05, 1)
      tmp.o.updateMatrix()
      mesh.setMatrixAt(i, tmp.o.matrix)
      mesh.setColorAt(i, tmp.c.set(wall ? C.ink : on ? C.cable : looked ? '#d2c78c' : C.label))
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })
  const { w, h, d, x } = AT.path
  return (
    <group position-x={x} {...go.path}>
      <Case w={w} h={h} d={d}>
        <Print text="Pathfinder" position={[0, 0.03, 0.012]} size={0.2} />
      </Case>
      <group position={[0, h + 0.52, -0.02]} rotation-x={0.42}>
        <RoundedBox args={[w - 0.1, 0.16, 2.1]} radius={0.05} material={mat.dark} castShadow receiveShadow />
        <instancedMesh
          ref={tiles} args={[geo, paint, GX * GY]} position-y={0.08} castShadow receiveShadow frustumCulled={false}
          onPointerMove={(e) => { if (onSheet(e) || e.instanceId === undefined) return; board.held = e.instanceId; board.aim(e.instanceId) }}
          onPointerOver={overTiles.onPointerOver} onPointerOut={overTiles.onPointerOut}
          onPointerLeave={() => { board.held = -1 }}
          onClick={(e) => {
            // From the overview the squares are tiny, so a click there means "take me to it".
            if (onSheet(e) || e.instanceId === undefined || isOverview()) return
            e.stopPropagation()
            if (e.delta <= 5) board.toggle(e.instanceId)
          }}
        />
      </group>
    </group>
  )
}

/** 6. The arcade cabinet. */
export function Arcade() {
  const { w, h, d, x } = AT.arcade
  const texture = useDemoTexture(arcade, x)
  const pressed = useRef(0)
  return (
    <group position-x={x} {...go.arcade}>
      <Case w={w} h={h} d={d} paint={mat.label}>
        <RoundedBox args={[w - 0.24, 0.42, 0.16]} radius={0.05} material={mat.ink} position={[0, h / 2 - 0.42, 0.02]} castShadow />
        <Print text="Arcade" color={C.label} position={[0, h / 2 - 0.42, 0.115]} size={0.24} />
        <Screen unit={5} w={1.6} h={1.3} texture={texture} position={[0, 0.3, 0]} />
      </Case>
      <group position={[0, 1.08, d / 2 + 0.26]} rotation-x={-0.95}>
        <RoundedBox args={[w - 0.1, 0.78, 0.2]} radius={0.06} material={mat.casing} castShadow receiveShadow />
        <mesh position={[-0.45, 0, 0.27]} rotation-x={Math.PI / 2} material={mat.steel} castShadow><cylinderGeometry args={[0.035, 0.045, 0.36, 16]} /></mesh>
        <mesh position={[-0.45, 0, 0.47]} material={mat.ink} castShadow><sphereGeometry args={[0.12, 24, 18]} /></mesh>
        <group
          position={[0.4, 0, 0.08]} {...overJump} onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => {
            if (onSheet(e)) return
            pressed.current = performance.now()
            if (!getUI().playing) setUI({ playing: true })
            else arcade.jump()
          }}
        >
          <Push at={() => pressed.current} r={0.2} paint={mat.cable} />
        </group>
      </group>
    </group>
  )
}

/** 7. Cockpit panel: an artificial horizon and a dial, both drawn for this site. */
function Dial({ r, children, ...rest }: ThreeElements['group'] & { r: number }) {
  return (
    <group {...rest}>
      <mesh rotation-x={Math.PI / 2} material={mat.casing} castShadow receiveShadow><cylinderGeometry args={[r * 1.12, r * 1.12, 1, 64]} /></mesh>
      <mesh position-z={0.5} material={mat.dark} castShadow><torusGeometry args={[r * 1.04, r * 0.085, 20, 72]} /></mesh>
      <group position-z={0.51}>{children}</group>
    </group>
  )
}

function Horizon({ r }: { r: number }) {
  const disc = useRef<THREE.Mesh>(null)
  const texture = useMemo(() => {
    const cv = document.createElement('canvas')
    cv.width = 512; cv.height = 1024
    const g = cv.getContext('2d')!
    g.fillStyle = '#dfe8d6'; g.fillRect(0, 0, 512, 512)
    g.fillStyle = '#5a4030'; g.fillRect(0, 512, 512, 512)
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 30px B612, sans-serif'
    for (let k = -3; k <= 3; k++) {
      g.fillStyle = k > 0 ? C.ink : C.label
      const y = 512 - k * 88
      if (k === 0) { g.fillRect(0, y - 4, 512, 8); continue }
      g.fillRect(256 - 74, y - 3, 148, 6)
      g.fillText(String(Math.abs(k) * 10), 256 - 108, y); g.fillText(String(Math.abs(k) * 10), 256 + 108, y)
      g.fillRect(256 - 36, y + 41, 72, 5)
    }
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
    t.repeat.set(1, 0.5); t.offset.set(0, 0.25)
    return t
  }, [])
  useFrame((_, dt) => {
    if (!bit.live(6)) return
    const m = disc.current!
    m.rotation.z = damp(m.rotation.z, (signal.x - 0.5) * 1.5, 6, dt)
    texture.offset.y = damp(texture.offset.y, 0.25 + (0.5 - signal.y) * 0.34, 6, dt)
  })
  return (
    <>
      <mesh ref={disc}><circleGeometry args={[r, 64]} /><meshStandardMaterial map={texture} roughness={0.6} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * r * 0.55, 0, 0.05]}>
          <mesh material={mat.cable} castShadow><boxGeometry args={[r * 0.42, 0.055, 0.03]} /></mesh>
          <mesh material={mat.cable} position={[-s * r * 0.19, -0.07, 0]}><boxGeometry args={[0.055, 0.16, 0.03]} /></mesh>
        </group>
      ))}
      <mesh material={mat.cable} position-z={0.05}><sphereGeometry args={[0.05, 20, 14]} /></mesh>
    </>
  )
}

function Needle({ r }: { r: number }) {
  const needle = useRef<THREE.Group>(null)
  const v = useRef(0)
  const face = useMemo(() => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 640
    const g = cv.getContext('2d')!
    g.fillStyle = C.ink; g.fillRect(0, 0, 640, 640)
    g.translate(320, 320)
    g.fillStyle = g.strokeStyle = C.label
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 66px B612, sans-serif'
    for (let i = 0; i <= 50; i++) {
      const a = -2.3 + (i / 50) * 4.6, big = i % 5 === 0
      g.save(); g.rotate(a); g.lineWidth = big ? 10 : 4
      g.beginPath(); g.moveTo(0, -300); g.lineTo(0, big ? -250 : -272); g.stroke(); g.restore()
      if (i % 10 === 0) g.fillText(String(i / 5), Math.sin(a) * 196, -Math.cos(a) * 196)
    }
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
    return t
  }, [])
  useFrame((_, dt) => {
    // A light spring, so the needle overshoots a little like a real one.
    const n = needle.current!, step = Math.min(dt, 1 / 30), goal = bit.dark(6) ? 2.3 : 2.3 - signal.x * 4.6 // no signal: falls to zero
    if (bit.frozen[6]) return
    if (signal.reduced) { n.rotation.z = goal; return }
    v.current += ((goal - n.rotation.z) * 130 - v.current * 11) * step
    n.rotation.z += v.current * step
  })
  return (
    <>
      <mesh><circleGeometry args={[r, 64]} /><meshStandardMaterial map={face} roughness={0.5} /></mesh>
      <group ref={needle} position-z={0.06}>
        <mesh position-y={r * 0.34} material={mat.cable} castShadow><boxGeometry args={[0.055, r * 0.94, 0.025]} /></mesh>
        <mesh rotation-x={Math.PI / 2} material={mat.steel}><cylinderGeometry args={[0.1, 0.1, 0.08, 32]} /></mesh>
      </group>
    </>
  )
}

export function Cockpit() {
  const { w, h, d, x } = AT.cockpit
  return (
    <group position-x={x} {...go.cockpit}>
      <Case w={w} h={h} d={d} paint={mat.body}>
        <Print text="Cockpit" color={C.label} position={[0, 0, 0.012]} size={0.2} />
      </Case>
      <Dial r={1.08} position={[-0.72, h + 1.28, 0]}><Horizon r={1.08} /></Dial>
      <Dial r={0.76} position={[1.34, h + 0.94, 0]}><Needle r={0.76} /></Dial>
    </group>
  )
}
