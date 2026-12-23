/* Small things on the shelf. Some show from the start, the rest with the ending. */
import { RoundedBox } from '@react-three/drei'
import { useMemo } from 'react'
import * as THREE from 'three'
import { mat } from './parts'
import { SHELF, WALL } from './Room'

/** A ball's surface: `shade` gives a color for every direction. */
function ball(shade: (x: number, y: number, z: number) => string) {
  const W = 256, H = 128, cv = document.createElement('canvas')
  cv.width = W; cv.height = H
  const g = cv.getContext('2d')!
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
    const a = (u / W) * Math.PI * 2, b = ((v + 0.5) / H) * Math.PI
    g.fillStyle = shade(-Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b))
    g.fillRect(u, v, 1, 1)
  }
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })
}
const G = 1.618
const CORNERS = [[0, 1, G], [0, -1, G], [0, 1, -G], [0, -1, -G], [1, G, 0], [-1, G, 0], [1, -G, 0], [-1, -G, 0], [G, 0, 1], [G, 0, -1], [-G, 0, 1], [-G, 0, -1]].map((v) => v.map((c) => c / Math.hypot(1, G)))
/** The seam of a tennis ball: how far a direction is from it. */
const seam = (x: number, y: number, z: number) => Math.abs(Math.asin(y) - 0.62 * Math.cos(2 * Math.atan2(z, x)))

const makeBalls = () => ({
  football: ball((x, y, z) => {
    const near = CORNERS.map(([a, b, c]) => a * x + b * y + c * z).sort((p, q) => q - p)
    return near[0] > 0.935 ? '#2b1b2e' : near[0] - near[1] < 0.022 ? '#b9bdb2' : '#f1f4ea'
  }),
  basketball: ball((x, y, z) => (Math.abs(y) < 0.025 || Math.abs(x) < 0.025 || Math.abs(Math.abs(z) - 0.62) < 0.025 ? '#2b1b2e' : '#b0683a')),
  cricket: ball((x, y, z) => (Math.abs(z) < 0.05 ? '#e8dcc8' : Math.abs(Math.abs(z) - 0.12) < 0.02 && Math.sin(Math.atan2(y, x) * 40) > 0 ? '#e8dcc8' : '#6f2526')),
  tennis: ball((x, y, z) => (seam(x, y, z) < 0.07 ? '#f1f4ea' : '#b8c456')),
})

/** A mountain with the way up it. */
function mountain() {
  const cv = document.createElement('canvas')
  cv.width = 420; cv.height = 340
  const g = cv.getContext('2d')!
  const area = (color: string, pts: number[][]) => {
    g.fillStyle = color
    g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill()
  }
  area('#dfe5d3', [[0, 0], [420, 0], [420, 340], [0, 340]])
  area('#a9b99f', [[0, 210], [70, 150], [120, 190], [190, 120], [420, 230], [420, 340], [0, 340]])
  area('#5f755b', [[40, 340], [215, 66], [262, 118], [290, 104], [420, 300], [420, 340]])
  area('#f1f4ea', [[215, 66], [174, 131], [196, 122], [212, 142], [232, 120], [250, 134], [262, 118]])
  area('#2b1b2e', [[0, 300], [110, 262], [230, 300], [420, 280], [420, 340], [0, 340]])
  g.strokeStyle = '#f1f4ea'; g.lineWidth = 4; g.setLineDash([9, 9]); g.lineJoin = 'round'
  g.beginPath(); [[120, 268], [190, 236], [150, 204], [232, 184], [196, 158], [214, 74]].forEach(([x, y]) => g.lineTo(x, y)); g.stroke()
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 })
}

/** Someone sitting on a hilltop at night, looking at the sky. */
const height = (x: number) => 0.4 * Math.exp(-(((x + 0.12) / 0.4) ** 2)) + 0.2 * Math.exp(-(((x - 0.52) / 0.22) ** 2)) + 0.12 * Math.exp(-(((x + 0.68) / 0.16) ** 2))
function hill() {
  const g = new THREE.PlaneGeometry(1.8, 0.42, 64, 14).rotateX(-Math.PI / 2)
  const p = g.attributes.position
  let s = 5
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i)
    const slope = Math.max(0, 1 - (z / 0.21) ** 2) ** 0.6 * Math.max(0, 1 - (x / 0.9) ** 6)
    p.setY(i, slope * (height(x) + (rnd() - 0.5) * 0.022))
  }
  const flat = g.toNonIndexed()
  flat.computeVertexNormals()
  return flat
}
const grass = new THREE.MeshStandardMaterial({ color: '#66785a', roughness: 0.95 })
const limb = (from: number[], to: number[], r: number) => {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a)
  const g = new THREE.CapsuleGeometry(r, d.length(), 5, 12)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
  return g.translate((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2)
}
/** Leaning back on both hands, knees up. */
const makePerson = () => ({
  legs: [-1, 1].flatMap((k) => [limb([0, 0.035, k * 0.028], [0.1, 0.105, k * 0.036], 0.022), limb([0.1, 0.105, k * 0.036], [0.165, 0.012, k * 0.036], 0.018)]),
  coat: [limb([-0.005, 0.045, 0], [-0.06, 0.16, 0], 0.044), ...[-1, 1].map((k) => limb([-0.062, 0.165, k * 0.042], [-0.135, 0.02, k * 0.062], 0.015))],
})

function Stargazer() {
  const land = useMemo(hill, []), person = useMemo(makePerson, [])
  return (
    <>
      <mesh geometry={land} material={grass} castShadow receiveShadow />
      <group position={[-0.1, 0.392, 0.01]} scale={1.35}>
        {person.legs.map((g, i) => <mesh key={i} geometry={g} material={mat.ink} castShadow />)}
        {person.coat.map((g, i) => <mesh key={i} geometry={g} material={mat.label} castShadow />)}
        <mesh position={[-0.083, 0.245, 0]} material={skin}><sphereGeometry args={[0.038, 18, 14]} /></mesh>
        <mesh position={[-0.092, 0.254, 0]} material={mat.ink} castShadow><sphereGeometry args={[0.04, 18, 14]} /></mesh>
      </group>
    </>
  )
}
const skin = new THREE.MeshStandardMaterial({ color: '#b98a66', roughness: 0.8 })

function Suitcase() {
  return (
    <group position-y={0.3}>
      <RoundedBox args={[0.92, 0.6, 0.26]} radius={0.06} smoothness={4} material={mat.casing} castShadow />
      {[-0.27, 0.27].map((x) => <mesh key={x} position-x={x} material={mat.body}><boxGeometry args={[0.075, 0.612, 0.272]} /></mesh>)}
      <mesh position={[0, 0.3, 0]} material={mat.body} castShadow><torusGeometry args={[0.11, 0.022, 10, 24, Math.PI]} /></mesh>
      {/* Stickers from the road */}
      <mesh position={[-0.05, 0.08, 0.133]} rotation-z={0.2} material={mat.label}><circleGeometry args={[0.085, 28]} /></mesh>
      <mesh position={[0.1, -0.12, 0.133]} rotation-z={-0.15} material={mat.label}><planeGeometry args={[0.17, 0.1]} /></mesh>
      <mesh position={[-0.05, 0.075, 0.135]} rotation-z={0.2} material={mat.dark}><circleGeometry args={[0.055, 3]} /></mesh>
    </group>
  )
}

function Gamepad() {
  return (
    <group position={[0, 0.25, 0]} rotation-x={-0.35}>
      <RoundedBox args={[0.56, 0.3, 0.12]} radius={0.055} smoothness={4} material={mat.body} castShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.27, -0.1, 0]} rotation-z={s * 0.35} material={mat.body} castShadow><capsuleGeometry args={[0.095, 0.2, 8, 18]} /></mesh>
      ))}
      {[[-0.11, -0.06], [0.11, -0.06]].map(([x, y]) => (
        <mesh key={x} position={[x, y, 0.085]} rotation-x={Math.PI / 2} material={mat.casing} castShadow><cylinderGeometry args={[0.052, 0.045, 0.06, 20]} /></mesh>
      ))}
      <mesh position={[-0.22, 0.05, 0.064]} material={mat.label}><boxGeometry args={[0.12, 0.036, 0.016]} /></mesh>
      <mesh position={[-0.22, 0.05, 0.064]} material={mat.label}><boxGeometry args={[0.036, 0.12, 0.016]} /></mesh>
      {[[0, 0.045], [0.045, 0], [0, -0.045], [-0.045, 0]].map(([x, y], i) => (
        <mesh key={i} position={[0.22 + x, 0.05 + y, 0.062]} material={mat.label}><sphereGeometry args={[0.021, 12, 10]} /></mesh>
      ))}
    </group>
  )
}

export function Hobbies() {
  const balls = useMemo(makeBalls, []), picture = useMemo(mountain, [])
  return (
    <group position={[0, SHELF + 0.07, WALL + 0.25]}>
      {([['basketball', 13.62, 0.24, -0.02], ['football', 14.1, 0.22, 0.02], ['cricket', 14.43, 0.085, 0.06], ['tennis', 14.62, 0.08, 0.02]] as const).map(([k, x, r, z]) => (
        <mesh key={k} material={balls[k]} position={[x, r, z]} rotation={[0.5, 0.6, 0.35]} castShadow><sphereGeometry args={[r, 32, 24]} /></mesh>
      ))}
      {/* A table tennis bat with its ball */}
      <group position={[15.02, 0.36, -0.08]} rotation={[-0.2, 0, 0.1]}>
        <mesh rotation-x={Math.PI / 2} material={mat.body} castShadow><cylinderGeometry args={[0.2, 0.2, 0.035, 36]} /></mesh>
        <mesh position-y={-0.26} material={mat.casing} castShadow><boxGeometry args={[0.065, 0.2, 0.05]} /></mesh>
      </group>
      <mesh position={[15.32, 0.05, 0.04]} material={mat.label} castShadow><sphereGeometry args={[0.05, 18, 14]} /></mesh>
      <group position={[16.2, 0, 0]}><Gamepad /></group>
      <group position={[17.75, 0, 0]}><Stargazer /></group>
      <group position={[20.75, 0, -0.04]} rotation-y={0.08}><Suitcase /></group>
      <group position={[22.2, 0.5, -0.1]} rotation-x={-0.12}>
        <mesh material={mat.dark} castShadow><boxGeometry args={[1.17, 0.97, 0.07]} /></mesh>
        <mesh material={picture} position-z={0.037}><planeGeometry args={[1.05, 0.85]} /></mesh>
      </group>
    </group>
  )
}
