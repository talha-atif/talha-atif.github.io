import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Cables } from './Cable'
import { CameraRig } from './CameraRig'
import { Arcade, Cockpit, CyberRange, FaultFinder, HeatMapUnit, InputStick, PathBoard } from './instruments'
import { cssColor, setMaterials } from './parts'
import { Cars } from './Cars' // CARS
import { woodTexture } from './wood'
import { progress } from '../loading'
import { useUI } from '../ui'

/**
 * Sends every object, texture and shader to the graphics card before the bench is shown.
 * Otherwise that happens the first time something scrolls into view, and the scroll stutters.
 */
function WarmUp({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    let gone = false
    const prepare = async () => {
      const pause = () => new Promise<void>((r) => { setTimeout(r, 0) })
      await pause()
      if (gone) return
      // 1. Shaders. The graphics driver builds them on the side, so ask how far it is.
      progress(0.3, 'Switching on the lights')
      gl.compile(scene, camera)
      type Program = { isReady?: () => boolean }
      const programs = (gl.info.programs ?? []) as unknown as Program[]
      for (let waited = 0; waited < 8000; waited += 30) {
        const done = programs.filter((p) => p.isReady?.() ?? true).length
        progress(0.3 + (0.4 * done) / Math.max(1, programs.length), 'Switching on the lights')
        if (done === programs.length) break
        await new Promise((r) => { setTimeout(r, 30) })
        if (gone) return
      }
      // 2. Pictures: labels, screens and wood, a few at a time so the page stays responsive.
      const pictures = new Set<THREE.Texture>()
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material
        for (const one of Array.isArray(m) ? m : m ? [m] : []) {
          const map = (one as THREE.MeshStandardMaterial).map
          if (map) pictures.add(map)
        }
      })
      let n = 0
      for (const t of pictures) {
        gl.initTexture(t)
        progress(0.7 + (0.22 * ++n) / pictures.size, 'Printing the labels')
        if (n % 4 === 0) await pause()
        if (gone) return
      }
      progress(0.95, 'Plugging in the cable')
      await pause()
      if (gone) return
      // 3. Shapes.
      // Draw one frame with nothing skipped for being out of view or hidden.
      const culled: THREE.Object3D[] = [], hidden: THREE.Object3D[] = []
      scene.traverse((o) => {
        if (o.frustumCulled) { o.frustumCulled = false; culled.push(o) }
        if (!o.visible && !o.userData.clickOnly) { o.visible = true; hidden.push(o) }
      })
      gl.shadowMap.needsUpdate = true
      gl.render(scene, camera)
      culled.forEach((o) => { o.frustumCulled = true })
      hidden.forEach((o) => { o.visible = false })
      onReady()
    }
    prepare()
    return () => { gone = true }
  }, [])
  return null
}

/** The light never moves, so shadows only need to follow the small moving parts: 20 times a second will do. */
function Shadows() {
  const { gl } = useThree()
  const since = useRef(0)
  useEffect(() => { gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = true }, [gl])
  useFrame((_, dt) => {
    since.current += dt
    if (since.current < 0.05) return
    since.current = 0
    gl.shadowMap.needsUpdate = true
  })
  return null
}

/** At night a soft lamp follows the camera along the bench. By day it stays off, but it stays in the scene: adding a light rebuilds every shader. */
function Lamp({ on }: { on: boolean }) {
  const lamp = useRef<THREE.SpotLight>(null)
  const dir = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }) => {
    const l = lamp.current!
    if (!on) { l.intensity = 0; return }
    camera.getWorldDirection(dir)
    const far = Math.min(30, camera.position.z / Math.max(0.2, -dir.z)) // distance to the instruments
    l.target.position.copy(camera.position).addScaledVector(dir, far)
    l.target.updateMatrixWorld()
    l.position.copy(l.target.position).add(dir.set(-0.25, 0.8, 0.65).multiplyScalar(far * 0.8))
    l.intensity = far * far * 0.95
  })
  return <spotLight ref={lamp} color="#fff9ef" angle={0.62} penumbra={1} decay={2} />
}

const LENGTH = 90, THICK = 0.6, DEPTH = 8.4
function Bench({ color }: { color: string }) {
  const [top, edge] = useMemo(() => [woodTexture(LENGTH, DEPTH), woodTexture(LENGTH, THICK)], [])
  return (
    <mesh position={[3, -THICK / 2, -0.2]} receiveShadow>
      <boxGeometry args={[LENGTH, THICK, DEPTH]} />
      {/* Box sides in order: right, left, top, bottom, front, back. */}
      {[edge, edge, top, edge, edge, edge].map((map, i) => (
        <meshStandardMaterial key={i} attach={`material-${i}`} color={color} map={map} roughness={0.8} />
      ))}
    </mesh>
  )
}

export default function Scene({ onReady }: { onReady: () => void }) {
  const [warm, setWarm] = useState(false)
  const { dark } = useUI()
  setMaterials() // the scene is drawn again whenever the look changes
  const [ready, setReady] = useState(false)
  const [dpr, setDpr] = useState(Math.min(1.75, window.devicePixelRatio))

  // Labels are printed onto the instruments, so the typeface has to be there first.
  useEffect(() => {
    document.fonts.load('700 64px B612').finally(() => setReady(true))
  }, [])
  if (!ready) return null

  return (
    <Canvas
      shadows="percentage"
      dpr={dpr}
      camera={{ fov: 30, near: 1, far: 80 }}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => { gl.toneMapping = THREE.NeutralToneMapping }}
      eventSource={document.body}
      eventPrefix="client"
    >
      <WarmUp onReady={() => { setWarm(true); onReady() }} />
      <Shadows />
      {/* Slow machine: draw fewer pixels. Judged only after loading, in at most two steps. */}
      {warm && <PerformanceMonitor onDecline={() => setDpr((d) => (d > 1 ? 1 : 0.75))} />}
      <CameraRig />
      <Lamp on={dark} />
      <hemisphereLight args={dark ? ['#ffffff', '#6a626c', 0.62] : ['#ffffff', '#93a08a', 1.15]} />
      <directionalLight
        position={[-7, 12, 9]} intensity={dark ? 1 : 2.3} color="#fffaf2" castShadow
        shadow-mapSize={[3072, 1536]} shadow-bias={-0.0004} shadow-normalBias={0.03}
        shadow-camera-left={-14} shadow-camera-right={26} shadow-camera-top={9} shadow-camera-bottom={-9}
        shadow-camera-near={1} shadow-camera-far={34}
      />
      <Environment resolution={128} frames={1} environmentIntensity={dark ? 0.2 : 0.45}>
        <color attach="background" args={['#aab5a2']} />
        <Lightformer intensity={3} position={[-6, 6, 6]} scale={[7, 5, 1]} target={[0, 0, 0]} />
        <Lightformer intensity={1.2} position={[8, 3, 4]} scale={[3, 7, 1]} target={[0, 0, 0]} />
      </Environment>
      <Bench color={cssColor('--bench')} />
      <InputStick />
      <HeatMapUnit />
      <FaultFinder />
      <CyberRange />
      <PathBoard />
      <Arcade />
      <Cockpit />
      <Cables />
      <Cars go={warm} />{/* CARS */}
    </Canvas>
  )
}
