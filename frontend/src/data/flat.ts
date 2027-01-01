// Floor plans: a list of rooms, in the format of shared/flat.json, which also has the sample flat.
// backend/app/flat.py works out the same things, and plan_checks.py there says which plans can be used.
import data from '../../../shared/flat.json'

export type Side = 'N' | 'S' | 'E' | 'W'
export interface Opening { side: Side; from: number; to: number; sill: number; head: number; type: 'window' | 'door' | 'gap'; leadsTo?: string }
type FurnishedKind = keyof typeof data.furnishedKinds
export type RoomKind = FurnishedKind | 'bathroom' | 'passage' | 'balcony' | 'other'
export const KIND_NAMES: Record<RoomKind, string> = {
  living: 'Living room', dining: 'Dining area', livingDining: 'Living and dining', kitchen: 'Kitchen', bedroom: 'Bedroom',
  bathroom: 'Bathroom', passage: 'Passage or foyer', balcony: 'Balcony', other: 'Other',
}
export interface RoomPlan {
  id: string; kind: RoomKind; name: string
  x: number; z: number // inner top-left corner in the flat
  w: number; d: number
  openings: Opening[]
}
/** Floor that must stay free of furniture, at a door or gap. */
export interface Entry { name: string; label: string; x0: number; z0: number; x1: number; z1: number }
export interface Spot { x: number; z: number; rot: number }

export const { height: HEIGHT, wall: WALL, walkway: WALKWAY } = data
/** Smallest and largest, in metres. */
export const ROOM_SIZE = data.roomSize as [number, number]
export const OPENING_WIDTHS = data.openingWidths as Record<Opening['type'], [number, number]>
export const SAMPLE_ROOMS = data.rooms as RoomPlan[]
/** Whose items suit each kind of room. Kinds that are not listed get no furniture, so they cost nothing. */
const ITEM_ROOMS: Partial<Record<RoomKind, string[]>> = data.furnishedKinds
export const isFurnished = (room: RoomPlan) => room.kind in ITEM_ROOMS
export const suits = (room: RoomPlan, itemRooms: string[]) => ITEM_ROOMS[room.kind]?.some((kind) => itemRooms.includes(kind)) ?? false
/** Outer size of all rooms together, without the outside walls. */
export const flatSize = (rooms: RoomPlan[]) => ({ w: Math.max(...rooms.map((r) => r.x + r.w)), d: Math.max(...rooms.map((r) => r.z + r.d)) })

export const wallLength = (room: RoomPlan, side: Side) => (side === 'N' || side === 'S' ? room.w : room.d)

/** One per door or gap. The first is the way in from the main door. */
export function entries(room: RoomPlan, rooms: RoomPlan[]): Entry[] {
  return room.openings.filter((o) => o.type !== 'window').map(({ side, from, to, type, leadsTo }) => {
    const depth = type === 'door' ? to - from : data.gapClearance // a door needs its own width to open
    const [x0, z0, x1, z1] = {
      N: [from, 0, to, depth],
      S: [from, room.d - depth, to, room.d],
      W: [0, from, depth, to],
      E: [room.w - depth, from, room.w, to],
    }[side]
    const name = rooms.find((r) => r.id === leadsTo)?.name.toLowerCase() ?? 'main door'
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
