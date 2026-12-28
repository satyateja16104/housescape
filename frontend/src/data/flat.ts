// The rooms are in shared/flat.json because the backend reads them too.
// backend/app/flat.py works out the same things.
import data from '../../../shared/flat.json'

export type Side = 'N' | 'S' | 'E' | 'W'
export interface Opening { side: Side; from: number; to: number; sill: number; head: number; type: 'window' | 'door' | 'gap'; leadsTo?: string }
export type RoomKind = 'living' | 'dining' | 'kitchen' | 'bedroom' | 'bathroom'
export interface RoomPlan {
  id: string; kind: RoomKind; name: string
  x: number; z: number // inner top-left corner in the flat
  w: number; d: number
  furnished: boolean
  openings: Opening[]
}
/** Floor that must stay free of furniture, at a door or gap. */
export interface Entry { name: string; label: string; x0: number; z0: number; x1: number; z1: number }
export interface Spot { x: number; z: number; rot: number }

export const { height: HEIGHT, wall: WALL, walkway: WALKWAY } = data
export const ROOMS = data.rooms as RoomPlan[]
export const roomById = (id: string) => ROOMS.find((r) => r.id === id)!
export const LIVING = roomById('living')
/** Bathrooms are shown but not furnished, so they cost nothing. */
export const FURNISHED = ROOMS.filter((r) => r.furnished)
/** Outer size of all rooms together, without the outside walls. */
export const FLAT_SIZE = { w: Math.max(...ROOMS.map((r) => r.x + r.w)), d: Math.max(...ROOMS.map((r) => r.z + r.d)) }

export const wallLength = (room: RoomPlan, side: Side) => (side === 'N' || side === 'S' ? room.w : room.d)

/** One per door or gap. The first is the way in from the main door. */
export function entries(room: RoomPlan): Entry[] {
  return room.openings.filter((o) => o.type !== 'window').map(({ side, from, to, type, leadsTo }) => {
    const depth = type === 'door' ? to - from : data.gapClearance // a door needs its own width to open
    const [x0, z0, x1, z1] = {
      N: [from, 0, to, depth],
      S: [from, room.d - depth, to, room.d],
      W: [0, from, depth, to],
      E: [room.w - depth, from, room.w, to],
    }[side]
    const name = leadsTo ? roomById(leadsTo).name.toLowerCase() : 'main door'
    return { name, label: leadsTo ? `Blocks the way to the ${name}` : 'Blocks the main door', x0, z0, x1, z1 }
  })
}

export const wallArea = (room: RoomPlan) =>
  2 * (room.w + room.d) * HEIGHT - room.openings.reduce((sum, o) => sum + (o.to - o.from) * (o.head - o.sill), 0)

/** Where an item of this size hangs at the room's window, or null if it cannot. */
export function windowSpot(room: RoomPlan, [width, depth]: [number, number, number]): Spot | null {
  const o = room.openings.find((p) => p.type === 'window')
  if (!o) return null
  const length = wallLength(room, o.side)
  if (width > length) return null
  const along = Math.min(Math.max((o.from + o.to) / 2, width / 2), length - width / 2)
  return {
    N: { x: along, z: depth / 2, rot: 0 },
    W: { x: depth / 2, z: along, rot: 90 },
    S: { x: along, z: room.d - depth / 2, rot: 180 },
    E: { x: room.w - depth / 2, z: along, rot: 270 },
  }[o.side]
}
