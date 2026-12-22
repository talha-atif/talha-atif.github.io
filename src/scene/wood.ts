import * as THREE from 'three'

/**
 * Wood grain for the bench, drawn in code. It is only light and dark, so the bench keeps
 * whatever color the current look gives it. The pattern repeats seamlessly along its length.
 */
const W = 1536, H = 576, PLANKS = 5

function makeNoise(seed: number) {
  const table = new Float32Array(4096)
  let s = seed
  for (let i = 0; i < table.length; i++) table[i] = (s = (s * 16807) % 2147483647) / 2147483647
  /** Smooth noise that wraps around after `px` steps in x. */
  return (x: number, y: number, px: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y)
    let u = x - x0, v = y - y0
    u = u * u * (3 - 2 * u)
    v = v * v * (3 - 2 * v)
    const at = (a: number, b: number) => table[((a % px) + b * 131) & 4095]
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * u
    const low = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * u
    return top + (low - top) * v
  }
}

let grain: HTMLCanvasElement | undefined
function drawGrain() {
  if (grain) return grain
  grain = document.createElement('canvas')
  grain.width = W
  grain.height = H
  const ctx = grain.getContext('2d')!
  const image = ctx.createImageData(W, H)
  const noise = makeNoise(4711)
  for (let y = 0, p = 0; y < H; y++) {
    const across = (y / H) * PLANKS
    const plank = Math.floor(across)
    const v = across - plank
    const shade = 0.95 + noise(plank * 7.3 + 0.5, plank + 40, 64) * 0.09
    const seam = Math.min(1, Math.min(v, 1 - v) / 0.014) // dark gap between two planks
    for (let x = 0; x < W; x++, p += 4) {
      const u = x / W
      const bend = noise(u * 6, across * 1.4 + plank * 9, 6) * 1.5 + noise(u * 20, across * 4 + plank * 5, 20) * 0.3
      const ring = 0.5 + 0.5 * Math.sin((v * 5 + bend + plank * 2.1) * 9)
      const fiber = noise(u * 90, y * 0.55, 90)
      const pore = noise(u * 260, y * 0.9 + 300, 260)
      let l = shade - 0.13 * ring * ring - 0.1 * fiber - (pore > 0.8 ? (pore - 0.8) * 0.5 : 0)
      l *= 0.62 + 0.38 * seam
      const c = Math.max(0, Math.min(1, l + 0.06)) * 255
      image.data[p] = image.data[p + 1] = image.data[p + 2] = c
      image.data[p + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return grain
}

/** `length` and `width` are the size of the surface the texture is for, in scene units. */
export function woodTexture(length: number, width: number) {
  const t = new THREE.CanvasTexture(drawGrain())
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(length / 22.5, width / 8.4)
  t.anisotropy = 8
  return t
}
