import { CATALOGUE } from '../data/catalogue'
import { entries, WALKWAY, windowSpot, type RoomPlan, type Spot } from '../data/flat'
import type { Item } from '../store'

type Placed = Pick<Item, 'type' | 'x' | 'z' | 'rot'>
type PlacedWithId = Placed & Pick<Item, 'id'>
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
export function placeInRoom(room: RoomPlan, item: Placed, x: number, z: number, snap = 0.1): { x: number; z: number } {
  const [hx, hz] = halfExtents(item)
  const fit = (v: number, half: number, size: number) => {
    if (half * 2 >= size) return size / 2
    if (v - half < snap) return half
    if (size - v - half < snap) return size - half
    return v
  }
  return { x: fit(x, hx, room.w), z: fit(z, hz, room.d) }
}

/** Problems per item id. Items without problems are left out. */
export function findIssues(room: RoomPlan, items: PlacedWithId[], rooms: RoomPlan[]): Record<string, string[]> {
  const clear = entries(room, rooms).map(({ label, x0, z0, x1, z1 }) => ({ label, quad: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as Point[] }))
  const out: Record<string, string[]> = {}
  const add = (id: string, text: string) => (out[id] ??= []).push(text)
  const solid = items.filter((i) => !CATALOGUE[i.type].flat).map((i) => ({ i, c: corners(i) }))
  solid.forEach(({ i, c }, n) => {
    if (c.some(([x, z]) => x < -TOUCH || z < -TOUCH || x > room.w + TOUCH || z > room.d + TOUCH)) add(i.id, 'Outside the room')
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
export function findSpot(room: RoomPlan, type: Item['type'], items: PlacedWithId[], rooms: RoomPlan[]): Spot {
  const atWindow = CATALOGUE[type].atWindow && windowSpot(room, CATALOGUE[type].size)
  if (atWindow) return atWindow
  for (const inset of [0, 0.5, 1, 1.5])
    for (const rot of [90, 0, 180, 270]) {
      const probe = { type, x: 0, z: 0, rot }
      const [hx, hz] = halfExtents(probe)
      const sideways = rot === 90 || rot === 270
      const span = sideways ? room.d : room.w
      for (let t = 0; t <= span; t += 0.1) {
        const x = sideways ? (rot === 90 ? hx + inset : room.w - hx - inset) : t
        const z = sideways ? t : rot === 0 ? hz + inset : room.d - hz - inset
        const at = placeInRoom(room, probe, x, z, 0)
        if (!findIssues(room, [...items, { id: '?', type, rot, ...at }], rooms)['?']) return { ...at, rot }
      }
    }
  return { x: room.w / 2, z: room.d / 2, rot: 0 }
}

const CELL = 0.025 // walkway grid, metres
const REACH = 0.6 // standing this close to the front of an item counts as reaching it

/**
 * Which items and entries can a person who needs WALKWAY metres of width not get to from the room's first entry?
 * backend/app/design_checks.py has the same rule; shared/layout-cases.json tests both.
 */
export function findWalkwayIssues(room: RoomPlan, items: PlacedWithId[], rooms: RoomPlan[]): { unreachable: string[]; blocked: string[] } {
  const r = WALKWAY / 2 - 1e-6
  const boxes = items.filter((i) => !CATALOGUE[i.type].flat).map((i) => {
    const [w, d] = CATALOGUE[i.type].size
    return { i, w: w / 2, d: d / 2, c: Math.cos(i.rot * RAD), s: Math.sin(i.rot * RAD) }
  })
  // the point in the item's own axes, where +z is its front
  const local = (b: (typeof boxes)[number], x: number, z: number): Point => {
    const dx = x - b.i.x, dz = z - b.i.z
    return [dx * b.c - dz * b.s, dx * b.s + dz * b.c]
  }
  const nx = Math.round(room.w / CELL) + 1, nz = Math.round(room.d / CELL) + 1
  const free = (n: number) => {
    const x = (n % nx) * CELL, z = Math.floor(n / nx) * CELL
    if (x < r || z < r || x > room.w - r || z > room.d - r) return false
    return boxes.every((b) => {
      const [u, v] = local(b, x, z)
      return Math.hypot(Math.max(0, Math.abs(u) - b.w), Math.max(0, Math.abs(v) - b.d)) >= r
    })
  }
  const ways = entries(room, rooms).map((e) => ({
    name: e.name, middle: Math.round((e.z0 + e.z1) / 2 / CELL) * nx + Math.round((e.x0 + e.x1) / 2 / CELL),
  }))
  const seen = new Uint8Array(nx * nz), walk: number[] = []
  const visit = (n: number) => { if (!seen[n]) { seen[n] = 1; if (free(n)) walk.push(n) } }
  visit(ways[0].middle)
  for (let k = 0; k < walk.length; k++) for (const step of [1, -1, nx, -nx]) visit(walk[k] + step)

  const reached = (b: (typeof boxes)[number]) => walk.some((n) => {
    const [u, v] = local(b, (n % nx) * CELL, Math.floor(n / nx) * CELL)
    return v > b.d && Math.hypot(Math.max(0, Math.abs(u) - b.w), v - b.d) <= REACH
  })
  return {
    unreachable: boxes.filter((b) => CATALOGUE[b.i.type].reach && !reached(b)).map((b) => b.i.id),
    blocked: ways.filter((way) => !walk.includes(way.middle)).map((way) => way.name),
  }
}
