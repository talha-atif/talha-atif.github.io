/*
 * OPTIONAL: two parked racing cars at the end of the bench. The platform floats and turns slowly; a click gives it a push.
 *
 * To remove them: delete this file and car.bin, and the lines marked CARS in Scene.tsx and App.tsx.
 *
 * Car shape: "F1 2022 concept car" by The 3D Dude, CC BY 4.0, made smaller and painted.
 * https://sketchfab.com/3d-models/f1-2022-concept-car-47bd9f66d55141958e09b7c75edfdab4
 */
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { signal } from '../signal'
import { useUI } from '../ui'
import { mat } from './parts'
import { hover, isOverview, onSheet, view } from './pointer'
import file from './car.bin?url'

/** car.bin is a gzip file: every column of numbers stored as small differences from the row before. */
async function load() {
  const res = await fetch(file)
  if (!res.ok || !res.body) throw new Error('no car')
  const raw = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const head = new DataView(raw), bytes = new Uint8Array(raw)
  const verts = head.getUint32(0, true), corners = head.getUint32(4, true)
  const low = [8, 12, 16].map((o) => head.getFloat32(o, true)), size = head.getFloat32(20, true)
  let at = 24
  const column = (n: number) => {
    const out = new Int32Array(n)
    for (let i = 0, last = 0; i < n; i++) {
      const z = bytes[at + i] | (bytes[at + n + i] << 8) | (bytes[at + 2 * n + i] << 16)
      out[i] = last += (z >>> 1) ^ -(z & 1)
    }
    at += 3 * n
    return out
  }
  const p = [column(verts), column(verts), column(verts)], o = [column(verts), column(verts)]
  const shade = column(verts), part = column(verts)
  const pos = new Float32Array(verts * 3), info = new Float32Array(verts * 2)
  const v = new THREE.Vector3()
  const normal = new Int16Array(verts * 4)
  for (let i = 0; i < verts; i++) {
    for (let c = 0; c < 3; c++) pos[i * 3 + c] = low[c] + (p[c][i] / 16383) * size
    let x = o[0][i] / 1023, y = o[1][i] / 1023
    const z = 1 - Math.abs(x) - Math.abs(y)
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]
    v.set(x, y, z).normalize().multiplyScalar(32767)
    normal.set([v.x, v.y, v.z, 0], i * 4)
    info[i * 2] = shade[i] / 255
    info[i * 2 + 1] = part[i]
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true))
  g.setAttribute('info', new THREE.BufferAttribute(info, 2))
  // Two lists of triangles in one: the whole car, then a coarse one for shadows and for far away.
  const fine = column(corners), few = head.getUint32(at, true)
  at += 4
  const index = new Uint16Array(corners + few)
  index.set(fine)
  index.set(column(few), corners)
  g.setIndex(new THREE.BufferAttribute(index, 1))
  g.userData = { fine: [0, corners], coarse: [corners, few] }
  return g
}

/** The lettering of one car: number on the left, name on the right. */
function letters(number: string) {
  const cv = document.createElement('canvas')
  cv.width = 1024; cv.height = 256
  const g = cv.getContext('2d')!
  g.fillStyle = '#fff'
  g.textAlign = 'center'; g.textBaseline = 'middle'
  g.font = 'italic 800 230px "Archivo Variable", sans-serif'
  g.fillText(number, 160, 138, 300)
  g.font = 'italic 750 118px "Archivo Variable", sans-serif'
  g.fillText('Talha Atif', 670, 134, 680)
  const t = new THREE.CanvasTexture(cv)
  t.anisotropy = 8
  return t
}

const PAINT = /* glsl */ `
  uniform vec3 uBase, uAccent, uLight;
  uniform sampler2D uLetters;
  varying vec3 vAt;
  varying vec2 vInfo;
  float past(float edge, float x) { float w = fwidth(x) + 1e-5; return smoothstep(edge - w, edge + w, x); }
  float between(float a, float b, float x) { return past(a, x) - past(b, x); }
  float ink(vec2 uv, vec2 from, vec2 to) {
    vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
    return texture2D(uLetters, mix(from, to, clamp(uv, 0.0, 1.0))).r * inside.x * inside.y;
  }
  // rgb = color, a = 1 for glossy paint, 0.5 for carbon, 0 for rubber, -1 for bare metal
  vec4 paint(vec3 p, vec3 n) {
    vec3 carbon = vec3(0.018, 0.019, 0.022), rubber = vec3(0.016);
    float side = abs(p.z);
    int part = int(vInfo.y + 0.5);
    if (part == 3) { // wheels
      vec2 c = p.x < 0.0 ? vec2(-1.725, 0.285) : vec2(0.992, 0.28);
      float r = distance(p.xy, c);
      // The red stripe of a soft tire, on both cars
      vec4 tire = vec4(mix(rubber, vec3(0.72, 0.012, 0.014), between(0.222, 0.234, r) * step(0.7, side)), 0.0);
      vec4 cover = vec4(mix(carbon * 1.6, uLight, between(0.168, 0.176, r)), 0.5);
      cover = mix(cover, vec4(vec3(0.62), -1.0), 1.0 - past(0.034, r));
      return mix(cover, tire, past(0.193, r));
    }
    if (part == 2 || part == 4) return vec4(carbon, 0.5);
    if (part == 1) { // rear wing
      vec3 c = mix(uBase, uAccent, past(0.61, p.y));
      c = mix(c, uLight, between(0.59, 0.61, p.y));
      return vec4(c, 1.0);
    }
    // Bodywork
    float slant = p.x - (p.y - 0.4) * 0.9;
    vec3 c = uBase;
    c = mix(c, uLight, between(-0.86, -0.8, slant));
    c = mix(c, uAccent, 1.0 - past(-0.9, slant));
    c = mix(c, uLight, between(-1.3, -1.27, slant));
    float sweep = p.y - 0.29 - 0.09 * smoothstep(0.7, -1.2, p.x);
    float low = (1.0 - past(0.0, sweep)) * (1.0 - past(0.78, p.x));
    c = mix(c, uAccent, between(0.0, 0.022, sweep) * (1.0 - past(0.62, p.x)));
    c = mix(c, uAccent, past(1.62, p.x + side * 0.5));
    c = mix(c, uLight, between(1.57, 1.6, p.x + side * 0.5));
    float gloss = 1.0;
    float black = low;
    // Front wing: dark planes, painted ends
    float wing = step(1.3, p.x) * step(0.105, side);
    c = mix(c, uAccent, wing);
    black = mix(black, 1.0 - past(0.68, side), wing);
    // The bar around the driver's head
    float halo = past(0.632, p.y) * past(-0.2, p.x) * (1.0 - past(0.8, p.x)) * (1.0 - step(0.3, side));
    black = max(black, halo);
    // Lettering
    float dir = p.z > 0.0 ? 1.0 : -1.0;
    float flank = step(0.3, n.z * dir);
    vec2 name = vec2((p.x + 0.22) * dir / 0.72 + 0.5, (p.y - 0.452) / 0.225 + 0.5);
    vec2 fin = vec2((p.x + 0.93) * dir / 0.27 + 0.5, (p.y - 0.6) / 0.22 + 0.5);
    vec2 nose = vec2(0.5 - p.z / 0.2, (1.17 - p.x) / 0.21 + 0.5);
    float text = ink(name, vec2(0.32, 0.0), vec2(1.0, 1.0)) * flank;
    text = max(text, ink(fin, vec2(0.0), vec2(0.312, 1.0)) * flank);
    text = max(text, ink(nose, vec2(0.0), vec2(0.312, 1.0)) * step(0.5, n.y));
    c = mix(c, uLight, text * (1.0 - black));
    float hole = 1.0 - smoothstep(0.05, 0.16, vInfo.x); // deep inside the inlets
    black = max(black, hole);
    return vec4(mix(c, carbon, black), mix(gloss, 0.5, black));
  }
`

/** What the paint reflects: a photo studio with long, narrow lamps. Drawn once. */
function studio(gl: THREE.WebGLRenderer) {
  const room = new THREE.Scene()
  const box = (color: string, strength: number, at: number[], size: number[]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }))
    m.position.set(at[0], at[1], at[2])
    m.lookAt(0, 0, 0)
    room.add(m)
  }
  room.background = new THREE.Color('#8d9488')
  box('#5d5b57', 1, [0, -4, 0], [40, 40, 0.1])
  box('#ffffff', 11, [-5, 7, 2.5], [10, 0.9, 0.1])
  box('#ffffff', 9, [5, 7, -2], [10, 0.7, 0.1])
  box('#fff6e6', 7, [-8, 2.6, 6], [1, 5, 0.1])
  box('#eef4ff', 5, [9, 2.4, 5], [0.8, 5, 0.1])
  const maker = new THREE.PMREMGenerator(gl)
  const { texture } = maker.fromScene(room, 0.01)
  maker.dispose()
  return texture
}

function carPaint(envMap: THREE.Texture, base: string, accent: string, light: string, number: string, metal: number) {
  const m = new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide, envMap })
  const uniforms = {
    uBase: { value: new THREE.Color(base) }, uAccent: { value: new THREE.Color(accent) },
    uLight: { value: new THREE.Color(light) }, uLetters: { value: letters(number) }, uMetal: { value: metal },
  }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 info; varying vec3 vAt; varying vec2 vInfo; varying vec3 vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vInfo = info; vUp = normal;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vUp; uniform float uMetal;\n${PAINT}`)
      .replace('#include <color_fragment>', 'vec4 look = paint(vAt, normalize(vUp)); diffuseColor.rgb = look.rgb; float glossy = smoothstep(0.5, 1.0, look.a);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = look.a < 0.0 ? 0.3 : mix(mix(0.85, 0.42, smoothstep(0.0, 0.5, look.a)), 0.38, glossy);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = look.a < 0.0 ? 1.0 : uMetal * glossy;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= mix(smoothstep(0.0, 0.5, look.a) * 0.35, 1.0, glossy);')
      .replace('#include <aomap_fragment>', `
        float ao = vInfo.x, soft = mix(0.45, 1.0, ao);
        reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao;
        reflectedLight.directDiffuse *= soft; reflectedLight.directSpecular *= soft;
        clearcoatSpecularIndirect *= ao;`)
  }
  m.customProgramCacheKey = () => 'car'
  return { m, letters: uniforms.uLetters.value }
}

const use = (g: THREE.BufferGeometry, which: 'fine' | 'coarse') => { const [from, count] = g.userData[which]; g.setDrawRange(from, count) }
const detail = {
  onBeforeRender: (_r: unknown, _s: unknown, _c: unknown, g: THREE.BufferGeometry) => use(g, isOverview() && Math.abs(view.stop - Math.round(view.stop)) < 0.2 ? 'coarse' : 'fine'),
  onBeforeShadow: (_r: unknown, _o: unknown, _c: unknown, _sc: unknown, g: THREE.BufferGeometry) => use(g, 'coarse'),
}

const SCALE = 0.66, R = 2.08, TOP = 1.62
const turntable = new THREE.CylinderGeometry(R, R, 0.1, 96)
const rim = new THREE.TorusGeometry(R, 0.018, 10, 128).rotateX(Math.PI / 2)
/** The platform floats above its base. BASE is how high the base is, FLOAT how high the platform hovers. */
const BASE = TOP - 0.2, FLOAT = TOP + 0.13
const foot = new THREE.CylinderGeometry(R - 0.1, R - 0.1, BASE, 96)
const glowRing = new THREE.RingGeometry(R - 0.62, R - 0.42, 96).rotateX(-Math.PI / 2)
const light = new THREE.MeshBasicMaterial({ color: '#ffe7bd' })
const LAP = 45 // seconds for one slow turn
const band = new THREE.CylinderGeometry(R - 0.093, R - 0.093, 0.44, 48, 1, true, -0.44, 0.88)
const helmet = new THREE.SphereGeometry(0.105, 28, 20)
const visor = new THREE.SphereGeometry(0.107, 24, 8, Math.PI * 0.62, Math.PI * 0.76, Math.PI * 0.4, Math.PI * 0.17)
const asphalt = new THREE.MeshStandardMaterial({ color: '#68656a', roughness: 0.92 })
/** Helmets, car 1 and car 2: base color, the stripe over the top, and the thin lines beside it. */
const HELMETS = [['#f4f1e6', '#b3261f', '#101d4a'], ['#1d1a20', '#f1ead6', '#2f7d5b']]
const gloss = HELMETS.map(([base, stripe, line]) => {
  const W = 256, H = 128, cv = document.createElement('canvas')
  cv.width = W; cv.height = H
  const g = cv.getContext('2d')!
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
    const side = Math.abs(Math.sin((u / W) * Math.PI * 2) * Math.sin(((v + 0.5) / H) * Math.PI)) // distance from the middle, 0 to 1
    g.fillStyle = side < 0.24 ? stripe : side > 0.32 && side < 0.4 ? line : base
    g.fillRect(u, v, 1, 1)
  }
  const map = new THREE.CanvasTexture(cv)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return new THREE.MeshPhysicalMaterial({ map, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 })
})

/** The painted box a car stands in on the grid: a line in front and two short sides. */
const Slot = () => [[1.42, 0, 0.05, 1.16], [1.14, 0.555, 0.6, 0.05], [1.14, -0.555, 0.6, 0.05]].map(([x, z, w, d]) => (
  <mesh key={z} material={mat.label} position={[x, 0.004, z]} rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[w, d]} /></mesh>
))

/** The words on the stand, wrapped around its side. */
function words() {
  const cv = document.createElement('canvas')
  cv.width = 1024; cv.height = 256
  const g = cv.getContext('2d')!
  g.fillStyle = '#f1ead6'
  g.textAlign = 'center'; g.textBaseline = 'middle'
  g.font = '700 104px B612, sans-serif'
  g.fillText('Abu Dhabi, 2021', 512, 128, 1000)
  const map = new THREE.CanvasTexture(cv)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.7 })
}

export function Cars({ go }: { go: boolean }) {
  const { gl, camera, scene } = useThree()
  const { dark } = useUI()
  const [shape, setShape] = useState<THREE.BufferGeometry | null>(null)
  const table = useRef<THREE.Group>(null), tip = useRef<THREE.Group>(null), cars = useRef<THREE.Group>(null)
  const turn = useRef({ at: 0, push: 0, time: 0, shown: 0, settled: false, seen: true })
  const over = useMemo(() => hover(), [])
  const plaque = useMemo(words, [])
  const paints = useMemo(() => {
    const env = studio(gl)
    return [
      carPaint(env, '#111820', '#00A19B', '#E8EDF0', '44', 0.55),
      carPaint(env, '#0B1D3A', '#D71920', '#F5F5F5', '88', 0.5),
    ]
  }, [])
  for (const p of paints) p.m.envMapIntensity = dark ? 0.55 : 1

  // Fetched once the rest of the bench is up, and sent to the graphics card before it is shown.
  useEffect(() => {
    if (!go) return
    let gone = false
    load().then(async (g) => {
      const trial = new THREE.Group()
      for (const p of paints) {
        gl.initTexture(p.letters)
        const one = new THREE.Mesh(g, p.m)
        one.receiveShadow = true
        trial.add(one)
      }
      await gl.compileAsync(trial, camera, scene)
      if (!gone) setShape(g)
    }).catch(() => {}) // without the file, the stand simply stays empty
    return () => { gone = true }
  }, [go])

  useFrame((_, dt) => {
    const t = turn.current, step = Math.min(dt, 0.05)
    if (!signal.reduced && !signal.paused) {
      t.push *= Math.exp(-step * 0.9)
      t.at += step * ((Math.PI * 2) / LAP + t.push)
      t.time += step
    }
    const g = table.current!, a = t.time
    g.rotation.y = t.at
    if (!signal.reduced) {
      // Waves whose lengths never line up, so the drift does not repeat: a small distance, up to 0.04.
      g.position.y = FLOAT + 0.022 * Math.sin(a * 0.83) + 0.013 * Math.sin(a * 1.37 + 1.1) + 0.008 * Math.sin(a * 2.29 + 4)
      tip.current!.rotation.set(0.005 * Math.sin(a * 0.61 + 2) + 0.003 * Math.sin(a * 1.13), 0, 0.005 * Math.sin(a * 0.47) + 0.003 * Math.sin(a * 0.97 + 1))
    }
    // Their shadows only have to be drawn where the stand can be seen.
    const seen = view.stop < 0.9 || view.stop > 8.2 || Math.abs(view.stop - 4) < 0.9
    if (seen !== t.seen) { t.seen = seen; cars.current!.traverse((o) => { if (o.userData.casts) o.castShadow = seen }) }
    if (shape && t.shown < 1) {
      t.shown = signal.reduced ? 1 : Math.min(1, t.shown + step * 1.8)
      cars.current!.scale.setScalar(SCALE * (1 - (1 - t.shown) ** 3))
      // While they appear, draw them even out of view: that sends them to the graphics card now, not mid-scroll.
      cars.current!.traverse((o) => { o.frustumCulled = false })
    } else if (shape && !t.settled) {
      t.settled = true
      cars.current!.traverse((o) => { o.frustumCulled = true })
    }
  })

  return (
    <group
      position={[20.45, 0, -2.3]} {...over}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (onSheet(e) || e.delta > 5) return
        e.stopPropagation()
        turn.current.push = Math.min(3, turn.current.push + 1.6) // a push: it spins up and slows down again
      }}
    >
      <mesh geometry={foot} material={mat.body} position-y={BASE / 2} castShadow receiveShadow />
      <mesh geometry={glowRing} material={light} position-y={BASE + 0.004} />
      <mesh geometry={band} material={plaque} position-y={BASE - 0.3} rotation-y={-0.62} />
      <group ref={tip}><group ref={table} position-y={FLOAT}>
        <mesh geometry={turntable} material={asphalt} position-y={-0.05} castShadow receiveShadow />
        <mesh geometry={rim} material={mat.steel} position-y={-0.02} />
        <group rotation-y={-2.08}>{[0, 1].map((i) => <group key={i} position={[i ? -0.35 * SCALE : 0.35 * SCALE, 0, i ? 0.62 : -0.62]}><Slot /></group>)}</group>
        <group ref={cars} rotation-y={-2.08} scale={0.001} visible={!!shape}>
          {shape && paints.map((p, i) => (
            <group key={i} position={[i ? 0.35 : -0.35, 0, i ? -0.94 : 0.94]}>
              <mesh {...detail} geometry={shape} material={p.m} userData={{ casts: true }} castShadow receiveShadow />
              <group position={[-0.13, 0.63, 0]} scale={[1.12, 1, 0.92]}>
                <mesh geometry={helmet} material={gloss[i]} castShadow />
                <mesh geometry={visor} material={mat.rubber} />
              </group>
            </group>
          ))}
        </group>
      </group></group>
    </group>
  )
}
