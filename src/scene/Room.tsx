/*
 * The room around the bench: a painted wall with a shelf, sun through a window you never see,
 * and a light under the shelf for the night. The light follows the visitor's clock.
 */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { clock } from '../clock'
import { bit, UNITS } from '../demos/bit'
import { signal } from '../signal'
import { getUI, useUI } from '../ui'
import { cssColor } from './parts'
import { view } from './pointer'
import { woodTexture } from './wood'

/** The day in steps. from = where the sun stands, sun = its strength, sky = light from everywhere, strip = the shelf light. */
type Moment = { h: number; from: number[]; color: string; sun: number; sky: number; tint: string; strip: number }
const night = { from: [-1, 0.62, 0.95], color: '#b9c8e6', sun: 0.6, sky: 1.2, tint: '#e6e2f2', strip: 1 }
const DAY: Moment[] = [
  { h: 0, ...night },
  { h: 5.5, ...night },
  { h: 7.5, from: [-1, 0.42, 0.95], color: '#ffd3a1', sun: 2.7, sky: 1.5, tint: '#fff0ea', strip: 0.25 },
  { h: 10, from: [-0.95, 0.7, 1], color: '#fff0d4', sun: 2.9, sky: 1.7, tint: '#ffffff', strip: 0 },
  { h: 13, from: [-0.7, 1, 1], color: '#fffaf0', sun: 2.9, sky: 1.8, tint: '#ffffff', strip: 0 },
  { h: 16, from: [-0.95, 0.66, 1], color: '#ffe3b3', sun: 2.9, sky: 1.65, tint: '#fff8f2', strip: 0 },
  { h: 18.5, from: [-1.1, 0.4, 0.9], color: '#ffb98a', sun: 3, sky: 1.4, tint: '#ffe2e0', strip: 0.15 },
  { h: 20.5, from: [-1.1, 0.4, 0.9], color: '#f0a08c', sun: 1, sky: 1.3, tint: '#f3dfea', strip: 0.8 },
  { h: 22, ...night },
  { h: 24, ...night },
]

const now = {
  uFrom: { value: new THREE.Vector3(-1, 0.7, 1) },
  uSway: { value: 0 },
  uRoom: { value: new THREE.Color() },
  uLeaves: { value: null as THREE.Texture | null },
  uStrip: { value: 0 },
  uScreens: { value: 0 },
  uStars: { value: 0 },
  uPale: { value: 0 },
  uSky: { value: null as THREE.Texture | null },
}

/** Leaves outside the window: only their soft shadow is ever seen. */
function leaves() {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 512
  const g = cv.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 512, 512)
  g.fillStyle = g.strokeStyle = '#000'
  let s = 77
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const leaf = (x: number, y: number, a: number, l: number) => {
    // Drawn again on the far side, so the picture repeats without a seam.
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
      g.save()
      g.translate(x + ox, y + oy)
      g.rotate(a)
      g.beginPath()
      g.moveTo(0, 0)
      g.quadraticCurveTo(l * 0.45, -l * 0.34, l, 0)
      g.quadraticCurveTo(l * 0.45, l * 0.34, 0, 0)
      g.fill()
      g.restore()
    }
  }
  for (let b = 0; b < 7; b++) {
    let x = rnd() * 512, y = rnd() * 512, a = rnd() * 6.28
    for (let i = 0; i < 13; i++) {
      x += Math.cos(a) * 20
      y += Math.sin(a) * 20
      a += (rnd() - 0.5) * 0.35
      leaf(x, y, a + 0.8 + rnd() * 0.4, 34 + rnd() * 22)
      leaf(x, y, a - 0.8 - rnd() * 0.4, 34 + rnd() * 22)
    }
  }
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

export const SHELF = 5.1, WALL = -4.4
const SUN = /* glsl */ `
  uniform vec3 uFrom, uRoom; uniform float uSway, uStrip, uScreens, uStars, uPale; uniform sampler2D uLeaves, uSky;
  varying vec3 vRoom;
  // Follow the light back from a point in the room to the window it came through.
  vec2 through(vec3 p) {
    vec3 n = vec3(-0.5, 0.0, 0.866);
    vec3 q = p + uFrom * ((13.0 - dot(p, n)) / dot(uFrom, n));
    return vec2(dot(q, vec3(0.866, 0.0, 0.5)), q.y);
  }
  float pane(float x, float half_, float soft) { return smoothstep(half_ + soft, half_ - soft, abs(x)); }
  float daylight(vec3 p) {
    vec2 q = through(p);
    vec2 slope = through(vec3(1.0, 0.0, 0.0)) - through(vec3(0.0));
    vec2 home = through(vec3(0.6, 3.6, ${WALL.toFixed(1)}));
    q -= home;
    float gap = 8.6, cell = floor(q.x / gap + 0.5);
    q.x -= cell * gap;
    q.y -= slope.y / slope.x * cell * gap;
    float w = pane(q.x, 2.3, 0.13) * pane(q.y, 3.3, 0.13);
    w *= 1.0 - pane(q.x, 0.09, 0.1);
    w *= 1.0 - 0.9 * pane(abs(q.y) - 1.12, 0.05, 0.1);
    vec2 s = vec2(sin(uSway * 0.7) + 0.4 * sin(uSway * 1.9), cos(uSway * 0.53)) * 0.012;
    float shade = texture2D(uLeaves, q / 7.0 + cell * 0.37 + s, 3.2).r * 0.6 + texture2D(uLeaves, q.yx / 5.2 + cell * 0.21 - s * 1.6, 4.0).r * 0.4;
    return w * mix(0.3, 1.0, smoothstep(0.3, 0.86, shade));
  }
`
/**
 * For the wall and the wood, which fill most of the window: a simple matte material, because every pixel counts.
 * Lets the sun reach a surface only through the window. Shadows of the instruments stay as they are.
 */
function sunlit(m: THREE.MeshLambertMaterial, extra: string, even: string, key: string) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, now)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRoom;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoom = (modelMatrix * vec4(position, 1.0)).xyz;')
    const lights = THREE.ShaderChunk.lights_fragment_begin.replace(
      /(getDirectionalLightInfo\( directionalLight, directLight \);)/,
      '$1\ndirectLight.color *= mix(0.42, 1.2, daylight(vRoom));',
    )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${SUN}`)
      .replace('#include <lights_fragment_begin>', lights)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse += diffuseColor.rgb * uRoom * ${even};\n${extra}`)
  }
  m.customProgramCacheKey = () => key
  return m
}

/** Soft dark where the instruments and the wall meet the wood, and the screens shining onto it at night. */
const ON_WOOD = /* glsl */ `
  float corner = 1.0 - 0.45 * exp(-(vRoom.z - ${WALL.toFixed(1)}) * 1.3);
  reflectedLight.indirectDiffuse *= corner;
  vec3 warm = vec3(1.0, 0.62, 0.3) * uStrip * 1.3 * exp(-(vRoom.z - ${WALL.toFixed(1)}) * 0.55);
  float glow = 0.0;
  glow += exp(-dot(vec2(vRoom.x + 3.9, (vRoom.z - 1.6) * 1.3), vec2(vRoom.x + 3.9, (vRoom.z - 1.6) * 1.3)) * 0.28);
  glow += 0.6 * exp(-dot(vec2(vRoom.x - 1.05, (vRoom.z - 1.4) * 1.3), vec2(vRoom.x - 1.05, (vRoom.z - 1.4) * 1.3)) * 0.6);
  glow += 0.6 * exp(-dot(vec2(vRoom.x - 4.85, (vRoom.z - 1.5) * 1.3), vec2(vRoom.x - 4.85, (vRoom.z - 1.5) * 1.3)) * 0.45);
  glow += 0.6 * exp(-dot(vec2(vRoom.x - 11.85, (vRoom.z - 1.5) * 1.3), vec2(vRoom.x - 11.85, (vRoom.z - 1.5) * 1.3)) * 0.6);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (warm + vec3(0.62, 0.3, 0.62) * glow * uScreens);
`
/** The wall: two tones of paint, darker towards the corner with the bench, washed by the light under the shelf. */
const ON_WALL = /* glsl */ `
  float below = ${SHELF.toFixed(1)} - vRoom.y;
  float corner = 1.0 - 0.4 * exp(-max(0.0, vRoom.y) * 1.1);
  corner *= mix(0.42, 1.0, smoothstep(-2.5, 0.0, vRoom.y));
  corner *= 1.0 - 0.3 * exp(-max(0.0, below - 0.1) * 3.0) * step(0.0, below) * (1.0 - uStrip);
  // For the ending even a pale wall has to turn dark enough for stars.
  reflectedLight.indirectDiffuse *= corner * (1.0 - uStars * uPale);
  float wash = step(0.1, below) * exp(-max(0.0, below) * 0.5) * (0.86 + 0.14 * sin(vRoom.x * 0.9));
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.56, 0.27) * wash * uStrip * 2.6;
  // The stars
  vec2 at = (vRoom.xy - vec2(12.0, 0.0)) / vec2(18.0, 11.0);
  float inside = step(0.0, at.x) * step(at.x, 1.0) * step(0.0, at.y) * step(at.y, 1.0);
  float twinkle = 0.86 + 0.14 * sin(uSway * 1.3 + floor(vRoom.x * 3.0) * 2.4 + floor(vRoom.y * 3.0) * 4.1);
  totalEmissiveRadiance += vec3(1.0, 0.95, 0.84) * texture2D(uSky, at).r * inside * uStars * twinkle * 1.15;
  // A little of it climbs over the shelf.
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.62, 0.36) * step(below, 0.1) * exp(min(0.0, below) * 0.28) * uStrip * 0.42;
`

export const sunlitWood = (m: THREE.MeshLambertMaterial | null) => { if (m && !m.userData.sun) { m.userData.sun = true; sunlit(m, ON_WOOD, '0.85', 'wood') } }

/** Two real constellations, from the true positions of their stars (degrees), and some faint ones around them. */
const DIPPER = [[206.9, 49.3], [201, 54.9], [193.5, 56], [183.9, 57], [165.9, 61.8], [165.5, 56.4], [178.5, 53.7], [183.9, 57]]
const ORION = [[88.8, 7.4], [81.3, 6.4], [83, -0.3], [78.6, -8.2], [86.9, -9.7], [85.2, -1.9], [88.8, 7.4]]
const BELT = [[83, -0.3], [84.1, -1.2], [85.2, -1.9]]
function starrySky() {
  const W = 2048, H = 1252, PX = W / 18 // pixels per unit of wall
  const cv = document.createElement('canvas')
  cv.width = W; cv.height = H
  const g = cv.getContext('2d')!
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H)
  const dot = (x: number, y: number, r: number, light: number) => {
    const glow = g.createRadialGradient(x, y, 0, x, y, r * 4)
    glow.addColorStop(0, `rgba(255,255,255,${light})`); glow.addColorStop(0.2, `rgba(255,255,255,${light * 0.75})`)
    glow.addColorStop(0.34, `rgba(255,255,255,${light * 0.16})`); glow.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = glow; g.fillRect(x - r * 4, y - r * 4, r * 8, r * 8)
  }
  let s = 1234
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 230; i++) dot(rnd() * W, rnd() * H * (i < 190 ? 0.52 : 1), 1.6 + rnd() ** 3 * 3, 0.2 + rnd() * 0.45)
  const draw = (stars: number[][], ra: number, dec: number, x: number, y: number, size: number) => {
    const k = Math.cos((dec * Math.PI) / 180)
    const at = stars.map(([a, d]) => [(x - 12 - (a - ra) * k * size) * PX, H - (y + (d - dec) * size) * PX])
    g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 2
    g.beginPath(); at.forEach(([a, b]) => g.lineTo(a, b)); g.stroke()
    at.forEach(([a, b]) => dot(a, b, 7, 1))
  }
  draw(DIPPER, 186, 55.5, 19.9, 7.35, 0.135)
  draw(ORION, 83.7, -1, 23.9, 7.35, 0.122); draw(BELT, 83.7, -1, 23.9, 7.35, 0.122)
  return new THREE.CanvasTexture(cv)
}

/** Hand-painted plaster: very soft clouds and a fine grain. */
function plaster() {
  const S = 512, cv = document.createElement('canvas')
  cv.width = cv.height = S
  const g = cv.getContext('2d')!
  let s = 991
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const grid = (n: number) => { const t = Array.from({ length: n * n }, rnd); return (x: number, y: number) => {
    const u = (x / S) * n, v = (y / S) * n, a = Math.floor(u), b = Math.floor(v)
    const f = (u - a) ** 2 * (3 - 2 * (u - a)), h = (v - b) ** 2 * (3 - 2 * (v - b))
    const at = (i: number, j: number) => t[(i % n) + (j % n) * n]
    return (at(a, b) * (1 - f) + at(a + 1, b) * f) * (1 - h) + (at(a, b + 1) * (1 - f) + at(a + 1, b + 1) * f) * h
  } }
  const big = grid(5), mid = grid(17), brushX = grid(64)
  const image = g.createImageData(S, S)
  for (let y = 0, p = 0; y < S; y++) for (let x = 0; x < S; x++, p += 4) {
    const l = 236 + big(x, y) * 10 + mid(x, y) * 5 + brushX(x, (y * 5) % S) * 3 + rnd() * 3
    image.data[p] = image.data[p + 1] = image.data[p + 2] = Math.min(255, l)
    image.data[p + 3] = 255
  }
  g.putImageData(image, 0, 0)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

const a = new THREE.Color(), b = new THREE.Color()
/** Sunlight, sky light and the wall. */
export function Room() {
  const { dark } = useUI()
  const sun = useRef<THREE.DirectionalLight>(null), sky = useRef<THREE.HemisphereLight>(null)
  const power = useRef({ level: 1, out: 0, since: 9 })
  const target = useMemo(() => { const o = new THREE.Object3D(); o.position.set(6, 1, -1); return o }, [])
  const made = useMemo(() => {
    now.uLeaves.value = leaves()
    now.uSky.value = starrySky()
    const paint = plaster()
    const wall = (w: number, h: number) => {
      const map = paint.clone()
      map.repeat.set(w / 9, h / 9)
      return sunlit(new THREE.MeshLambertMaterial({ map }), ON_WALL, '0.42', 'wall')
    }
    return {
      upper: wall(170, 40), lower: wall(170, 25),
      shelf: new THREE.MeshStandardMaterial({ map: woodTexture(90, 0.7), roughness: 0.7 }),
      strip: new THREE.MeshBasicMaterial({ color: '#ffd9a0' }),
    }
  }, [])
  made.upper.color.set(cssColor('--wall'))
  made.lower.color.set(cssColor('--wall-low'))
  made.shelf.color.set(cssColor('--shelf'))

  useFrame((_, dt) => {
    if (!signal.paused && !signal.reduced) now.uSway.value += Math.min(dt, 0.05)
    const h = clock.now()
    const i = Math.max(1, DAY.findIndex((m) => m.h >= h)), p = DAY[i - 1], q = DAY[i]
    const f = THREE.MathUtils.smoothstep(h, p.h, q.h), mix = (x: number, y: number) => x + (y - x) * f
    const from = now.uFrom.value.set(mix(p.from[0], q.from[0]), mix(p.from[1], q.from[1]), mix(p.from[2], q.from[2])).normalize()
    const s = sun.current!, k = sky.current!
    s.position.copy(target.position).addScaledVector(from, 24)
    s.color.copy(a.set(p.color)).lerp(b.set(q.color), f)
    s.intensity = mix(p.sun, q.sun)
    k.color.copy(a.set(p.tint)).lerp(b.set(q.tint), f)
    k.intensity = mix(p.sky, q.sky)
    now.uStrip.value = mix(p.strip, q.strip)
    now.uScreens.value = 0
    now.uRoom.value.set('#aab5a2').multiplyScalar(dark ? 0.2 : 0.45)
    // The ending: evening falls, the shelf light comes on and the stars come out.
    const goalStars = getUI().joined ? THREE.MathUtils.smoothstep(view.stop, 9.3, 9.9) : 0
    view.stars = signal.reduced ? goalStars : THREE.MathUtils.damp(view.stars, goalStars, 1.9, Math.min(dt, 0.05))
    if (view.stars < 0.002 && !goalStars) view.stars = 0
    const e = view.stars
    now.uStars.value = e
    now.uPale.value = dark ? 0 : 0.72
    s.intensity *= 1 - 0.93 * e
    k.intensity *= 1 - 0.7 * e
    now.uStrip.value = THREE.MathUtils.lerp(now.uStrip.value, 0.3, e)
    if (dark) { // night, whatever the clock says: moonlight, the shelf light and the screens
      s.color.set('#c3cfe8'); s.intensity = 1.5 - 1.2 * e
      k.color.set('#e4e2f4'); k.intensity = 0.95 - 0.35 * e
      now.uStrip.value = 2.1 - 0.8 * e
      now.uScreens.value = 1.5
    }
    // Instruments that lost their signal pull the lights down: one short dip, then dimmer until it is repaired.
    // A frozen instrument that nobody is waiting for stays hidden, just as it does from the monitor.
    const w = power.current, out = UNITS.filter((_, i) => bit.dark(i)).length
    if (out > w.out) w.since = 0
    w.out = out
    w.since += dt
    const goal = !out ? 1 : w.since < 0.16 && !signal.reduced ? 0.1 : 0.62 - out * 0.05
    w.level = THREE.MathUtils.damp(w.level, goal, out && !signal.reduced ? 11 : 3.5, Math.min(dt, 0.05))
    k.intensity *= 0.45 + 0.55 * w.level
    s.intensity *= 0.7 + 0.3 * w.level
    now.uStrip.value *= w.level ** 1.6
    now.uScreens.value *= w.level
    made.strip.color.set('#ffd9a0').multiplyScalar(0.25 + Math.min(1, now.uStrip.value) * 0.9)
  }, -2)

  return (
    <>
      <hemisphereLight ref={sky} groundColor={dark ? '#5d5a66' : '#93a08a'} />
      <primitive object={target} />
      <directionalLight
        ref={sun} target={target} castShadow
        shadow-mapSize={[3072, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={2.5}
        shadow-camera-left={-19} shadow-camera-right={19} shadow-camera-top={12} shadow-camera-bottom={-12}
        shadow-camera-near={1} shadow-camera-far={50}
      />
      <mesh renderOrder={3} material={made.upper} position={[6, SHELF + 20, WALL]} receiveShadow><planeGeometry args={[170, 40]} /></mesh>
      <mesh renderOrder={3} material={made.lower} position={[6, SHELF - 12.5, WALL]} receiveShadow><planeGeometry args={[170, 25]} /></mesh>
      <mesh material={made.shelf} position={[6, SHELF, WALL + 0.23]} castShadow receiveShadow><boxGeometry args={[90, 0.14, 0.46]} /></mesh>
      <mesh material={made.strip} position={[6, SHELF - 0.085, WALL + 0.12]}><boxGeometry args={[90, 0.03, 0.08]} /></mesh>
    </>
  )
}
