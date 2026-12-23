import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

/**
 * The sheets of text hide a large part of the window. This marks the area behind them as taken before
 * anything else is drawn, so the graphics card skips every pixel nobody can see.
 */
const KEEP = 90 // page pixels left drawn along the top and bottom, so fast scrolling never shows a gap
export function Behind() {
  const mesh = useRef<THREE.Mesh>(null)
  const sheets = useMemo(() => [...document.querySelectorAll<HTMLElement>('.panel .copy')], [])
  const material = useMemo(() => new THREE.ShaderMaterial({
    colorWrite: false, depthFunc: THREE.AlwaysDepth, depthWrite: true,
    uniforms: { uBox: { value: [new THREE.Vector4(), new THREE.Vector4()] } },
    vertexShader: `
      uniform vec4 uBox[2]; attribute float which;
      void main() { vec4 b = which < 0.5 ? uBox[0] : uBox[1]; gl_Position = vec4(mix(b.xy, b.zw, position.xy), -1.0, 1.0); }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
  }), [])
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3))
    g.setAttribute('which', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 1, 1, 1], 1))
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
    return g
  }, [])
  useFrame(({ size }) => {
    const boxes = material.uniforms.uBox.value as THREE.Vector4[]
    boxes.forEach((b) => b.set(0, 0, 0, 0))
    let n = 0
    for (const s of sheets) { // at most two are in the window at once
      const r = s.getBoundingClientRect()
      const top = r.top + KEEP, bottom = r.bottom - KEEP
      if (n > 1 || bottom < 0 || top > size.height || bottom <= top) continue
      const x = (v: number) => (v / size.width) * 2 - 1, y = (v: number) => 1 - (v / size.height) * 2
      boxes[n++].set(x(r.left + 6), y(bottom), x(r.right - 6), y(top))
    }
    mesh.current!.visible = n > 0
  })
  return <mesh ref={mesh} geometry={geometry} material={material} renderOrder={-10} frustumCulled={false} raycast={() => null} />
}
