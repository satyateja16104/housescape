import { CATALOGUE } from '../data/catalogue'
import { KEEP_CLEAR, ROOM } from '../data/room'
import type { Item } from '../store'

type Placed = Pick<Item, 'type' | 'x' | 'z' | 'rot'>
type Point = [number, number]
const RAD = Math.PI / 180
const TOUCH = 0.01 // items may touch, or overlap by less than 1 cm

export function corners({ type, x, z, rot }: Placed): Point[] {
  const [w, d] = CATALOGUE[type].size
  const c = Math.cos(rot * RAD), s = Math.sin(rot * RAD)
  // same direction as a three.js rotation about y
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as Point[]).map(([a, b]) => {
    const px = (a * w) / 2, pz = (b * d) / 2
    return [x + px * c + pz * s, z - px * s + pz * c]
  })
}

// Separating-axis test for two convex quads.
export function overlaps(a: Point[], b: Point[]) {
  for (const q of [a, b])
    for (let i = 0; i < 2; i++) {
      const nx = q[i + 1][1] - q[i][1], nz = q[i][0] - q[i + 1][0], len = Math.hypot(nx, nz)
      const range = (p: Point[]) => {
        const v = p.map(([x, z]) => (x * nx + z * nz) / len)
        return [Math.min(...v), Math.max(...v)]
      }
      const [a0, a1] = range(a), [b0, b1] = range(b)
      if (Math.min(a1, b1) - Math.max(a0, b0) <= TOUCH) return false
    }
  return true
}

/** Half width and half depth of the item's bounding box after rotation. */
export function halfExtents(item: Placed): Point {
  const p = corners(item)
  return [Math.max(...p.map((q) => q[0])) - item.x, Math.max(...p.map((q) => q[1])) - item.z]
}

/** Keep an item inside the room, and pull it flush when it is close to an edge. */
export function placeInRoom(item: Placed, x: number, z: number, snap = 0.1): { x: number; z: number } {
  const [hx, hz] = halfExtents(item)
  const fit = (v: number, half: number, size: number) => {
    if (half * 2 >= size) return size / 2
    if (v - half < snap) return half
    if (size - v - half < snap) return size - half
    return v
  }
  return { x: fit(x, hx, ROOM.w), z: fit(z, hz, ROOM.d) }
}

const clear = KEEP_CLEAR.map(({ label, rect: r }) => ({
  label,
  quad: [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]] as Point[],
}))

/** Problems per item id. Items without problems are left out. */
export function findIssues(items: Item[]): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  const add = (id: string, text: string) => (out[id] ??= []).push(text)
  const solid = items.filter((i) => !CATALOGUE[i.type].flat).map((i) => ({ i, c: corners(i) }))
  solid.forEach(({ i, c }, n) => {
    if (c.some(([x, z]) => x < -TOUCH || z < -TOUCH || x > ROOM.w + TOUCH || z > ROOM.d + TOUCH)) add(i.id, 'Outside the room')
    for (const k of clear) if (overlaps(c, k.quad)) add(i.id, k.label)
    for (const o of solid.slice(n + 1))
      if (overlaps(c, o.c)) {
        add(i.id, `Overlaps the ${CATALOGUE[o.i.type].name.toLowerCase()}`)
        add(o.i.id, `Overlaps the ${CATALOGUE[i.type].name.toLowerCase()}`)
      }
  })
  return out
}

/** First free spot for a new item: walls first, then the middle of the room. */
export function findSpot(type: Item['type'], items: Item[]): { x: number; z: number; rot: number } {
  const fixed = CATALOGUE[type].fixed
  if (fixed) return fixed
  for (const inset of [0, 0.5, 1, 1.5])
    for (const rot of [90, 0, 180, 270]) {
      const probe = { type, x: 0, z: 0, rot }
      const [hx, hz] = halfExtents(probe)
      const sideways = rot === 90 || rot === 270
      const span = sideways ? ROOM.d : ROOM.w
      for (let t = 0; t <= span; t += 0.1) {
        const x = sideways ? (rot === 90 ? hx + inset : ROOM.w - hx - inset) : t
        const z = sideways ? t : rot === 0 ? hz + inset : ROOM.d - hz - inset
        const at = placeInRoom(probe, x, z, 0)
        if (!findIssues([...items, { id: '?', level: 'basic', color: '', type, rot, ...at }])['?']) return { ...at, rot }
      }
    }
  return { x: ROOM.w / 2, z: ROOM.d / 2, rot: 0 }
}
