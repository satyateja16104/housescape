// Shared geometries, textures and materials. Textures are drawn in code, so
// there are no image files to download or license.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { FloorId } from '../data/catalogue'

let seed = 11
const rnd = (a = 1, b = 0) => ((seed = (seed * 16807) % 2147483647), b + (a - b) * (seed / 2147483647))

function draw(px: number, metresW: number, metresH: number, fn: (g: CanvasRenderingContext2D, s: number) => void, color = true) {
  const c = document.createElement('canvas')
  c.width = c.height = px
  fn(c.getContext('2d')!, px)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(1 / metresW, 1 / metresH)
  t.anisotropy = 8
  if (color) t.colorSpace = THREE.SRGBColorSpace
  return t
}

function grain(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, n: number, dark: string, alpha = 0.2) {
  g.save()
  g.beginPath(); g.rect(x, y, w, h); g.clip()
  g.strokeStyle = dark
  for (let i = 0; i < n; i++) {
    const v = y + rnd(h)
    g.globalAlpha = rnd(alpha, 0.03); g.lineWidth = rnd(2.4, 0.5)
    g.beginPath(); g.moveTo(x, v)
    g.bezierCurveTo(x + w * 0.3, v + rnd(8, -8), x + w * 0.6, v + rnd(8, -8), x + w, v + rnd(4, -4))
    g.stroke()
  }
  g.restore()
}

const planks = (cols: string[], dark: string) => draw(1024, 2.2, 1.1, (g, s) => {
  for (let r = 0; r < 8; r++) {
    let x = -rnd(380)
    while (x < s) {
      const l = rnd(620, 360)
      g.fillStyle = cols[Math.floor(rnd(cols.length))]
      g.fillRect(x, r * 128, l, 128)
      grain(g, x, r * 128, l, 128, 26, dark)
      g.fillStyle = dark; g.globalAlpha = 0.45; g.fillRect(x, r * 128, 2, 128); g.globalAlpha = 1
      x += l
    }
    g.fillStyle = dark; g.globalAlpha = 0.45; g.fillRect(0, r * 128, s, 2); g.globalAlpha = 1
  }
})

const marble = () => draw(1024, 1.2, 1.2, (g, s) => {
  const h = s / 2
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
    const x = a * h, y = b * h
    g.save(); g.beginPath(); g.rect(x, y, h, h); g.clip()
    g.fillStyle = ['#ebe6dc', '#e8e2d7', '#eee9e0', '#e6e0d5'][a + 2 * b]; g.fillRect(x, y, h, h)
    for (let i = 0; i < 12; i++) {
      g.strokeStyle = i % 3 ? '#c4bbab' : '#fffdf8'; g.globalAlpha = rnd(0.32, 0.06); g.lineWidth = rnd(7, 0.8)
      let px = x + rnd(h), py = y
      g.beginPath(); g.moveTo(px, py)
      while (py < y + h) { px += rnd(64, -36); py += rnd(70, 24); g.lineTo(px, py) }
      g.stroke()
    }
    g.restore(); g.globalAlpha = 1
    g.strokeStyle = '#c2b8a8'; g.lineWidth = 2; g.strokeRect(x, y, h, h)
  }
})

const FLOOR_TEX: Record<FloorId, () => THREE.Texture> = {
  oak: () => planks(['#c79b6e', '#cda478', '#bd9063', '#c59a6b', '#d2ab80'], '#6b4526'),
  walnut: () => planks(['#80573b', '#8a6044', '#744d33', '#7c5439', '#906649'], '#33200f'),
  marble,
}

const memo = <T>(make: (key: string) => T) => {
  const cache = new Map<string, T>()
  return (key: string) => {
    let v = cache.get(key)
    if (!v) cache.set(key, (v = make(key)))
    return v
  }
}

export const floorMaterial = memo((id) => new THREE.MeshStandardMaterial({
  map: FLOOR_TEX[id as FloorId](), roughness: id === 'marble' ? 0.22 : 0.5,
}))

let woodTex: THREE.Texture, clothTex: THREE.Texture, clothBump: THREE.Texture
const wood = () => (woodTex ??= draw(512, 1, 0.5, (g, s) => { g.fillStyle = '#fbf8f4'; g.fillRect(0, 0, s, s); grain(g, 0, 0, s, s, 150, '#6a4a30') }))
const weave = (color: boolean) => draw(256, 0.16, 0.16, (g, s) => {
  g.fillStyle = color ? '#f0f0f0' : '#808080'; g.fillRect(0, 0, s, s)
  for (let y = 0; y < s; y += 8) for (let x = 0; x < s; x += 8) {
    const over = (x + y) % 16 === 0
    g.fillStyle = over ? '#ffffff' : color ? '#dcdcdc' : '#3c3c3c'
    g.globalAlpha = rnd(0.9, 0.5); g.fillRect(x + 1, y + 1, 7, 7)
  }
  g.globalAlpha = 1
}, color)

export type Kind = 'wood' | 'fabric' | 'metal' | 'plain' | 'gloss' | 'leaf' | 'glow'
const get = memo((key) => {
  const [kind, color] = key.split('|') as [Kind, string]
  switch (kind) {
    case 'wood': return new THREE.MeshStandardMaterial({ color, map: wood(), roughness: 0.5 })
    case 'fabric': return new THREE.MeshStandardMaterial({
      color, map: (clothTex ??= weave(true)), bumpMap: (clothBump ??= weave(false)), bumpScale: 1.2, roughness: 0.95, side: THREE.DoubleSide,
    })
    case 'metal': return new THREE.MeshStandardMaterial({ color, metalness: 0.9, roughness: 0.32 })
    case 'gloss': return new THREE.MeshStandardMaterial({ color, roughness: 0.15 })
    case 'leaf': return new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide })
    case 'glow': return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, side: THREE.DoubleSide, roughness: 0.9 })
    default: return new THREE.MeshStandardMaterial({ color, roughness: 0.8 })
  }
})
export const material = (kind: Kind, color: string) => get(`${kind}|${color}`)

// Texture coordinates in metres, so grain and weave keep their real size.
function metreUV(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i))
    if (ax >= ay && ax >= az) u.setXY(i, p.getZ(i), p.getY(i))
    else if (ay >= az) u.setXY(i, p.getX(i), p.getZ(i))
    else u.setXY(i, p.getX(i), p.getY(i))
  }
  return g
}
const box = memo((key) => {
  const [w, h, d, r] = key.split('|').map(Number)
  return metreUV(r ? new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d))
})
export const boxGeometry = (w: number, h: number, d: number, r = 0) => box([w, h, d, r].join('|'))

export const curtainGeometry = memo((key) => {
  const [w, h] = key.split('|').map(Number)
  const g = new THREE.PlaneGeometry(w, h, 80, 1), p = g.attributes.position, u = g.attributes.uv
  for (let i = 0; i < p.count; i++) {
    p.setZ(i, Math.sin((p.getX(i) / 0.1) * Math.PI * 2) * 0.03)
    u.setXY(i, p.getX(i), p.getY(i))
  }
  g.computeVertexNormals()
  return g
})

/** One curved leaf, growing from the origin. */
export const leafGeometry = memo((key) => {
  const [len, wide, lean] = key.split('|').map(Number)
  const g = new THREE.PlaneGeometry(wide, len, 4, 8), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const v = p.getY(i) / len + 0.5, x = p.getX(i) * Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.08))
    p.setXYZ(i, x, v * len * (1 - lean * v * 0.35), v * v * len * lean - Math.abs(x) * 0.3)
  }
  g.computeVertexNormals()
  return g
})

export const rugTexture = memo((color) => {
  const base = new THREE.Color(color), dark = '#' + base.clone().multiplyScalar(0.55).getHexString()
  const t = draw(1024, 1, 1, (g, s) => {
    g.fillStyle = color; g.fillRect(0, 0, s, s)
    g.strokeStyle = dark; g.lineWidth = 9; g.strokeRect(36, 36, s - 72, s - 72)
    g.lineWidth = 3; g.strokeRect(58, 58, s - 116, s - 116)
    g.save(); g.beginPath(); g.rect(76, 76, s - 152, s - 152); g.clip()
    g.globalAlpha = 0.6; g.lineWidth = 4
    for (let i = -s; i < 2 * s; i += 109) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + s, s); g.moveTo(i, s); g.lineTo(i + s, 0); g.stroke() }
    g.restore()
    for (let i = 0; i < 60000; i++) { g.globalAlpha = rnd(0.12); g.fillStyle = i % 2 ? '#fff' : '#3a2c20'; g.fillRect(rnd(s), rnd(s), 1.5, 4) }
    g.globalAlpha = 1
  })
  return new THREE.MeshStandardMaterial({ map: t, roughness: 1, bumpMap: (clothBump ??= weave(false)), bumpScale: 0.6 })
})

/** Soft, out-of-focus street view behind the window. */
export const outsideMaterial = memo(() => new THREE.MeshBasicMaterial({
  toneMapped: false,
  map: draw(1024, 1, 1, (g, s) => {
    const sky = g.createLinearGradient(0, 0, 0, s)
    sky.addColorStop(0, '#a9cbe0'); sky.addColorStop(0.6, '#e9eff0'); sky.addColorStop(1, '#f3e9d8')
    g.fillStyle = sky; g.fillRect(0, 0, s, s)
    g.filter = 'blur(5px)'
    for (const [x, y, w, c] of [[-20, 380, 300, '#d9cdbb'], [330, 520, 260, '#cfc6b8'], [640, 320, 420, '#e3d7c5']] as const) {
      g.fillStyle = c; g.fillRect(x, y, w, s)
      g.fillStyle = '#8b9aa3'
      for (let j = y + 40; j < s; j += 74) for (let i = x + 30; i < x + w - 40; i += 66) g.fillRect(i, j, 34, 40)
    }
    g.fillStyle = '#7f9a68'
    for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(i * 70, 960 + rnd(30), rnd(90, 55), 0, 7); g.fill() }
  }),
}))
