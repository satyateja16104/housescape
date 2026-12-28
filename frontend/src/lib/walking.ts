// Where a person can stand in the walk view. All positions are in the flat, not in a room.
import { CATALOGUE } from '../data/catalogue'
import { ROOMS, roomById, WALL, type RoomPlan } from '../data/flat'
import type { Item } from '../store'
import { corners, overlaps } from './layout'

const FROM_WALL = 0.25, FROM_JAMB = 0.15, BODY = 0.18
type Area = [x0: number, z0: number, x1: number, z1: number]

const insides: Area[] = ROOMS.map((r) => [r.x + FROM_WALL, r.z + FROM_WALL, r.x + r.w - FROM_WALL, r.z + r.d - FROM_WALL])
/** The floor inside each doorway, reaching a little into the rooms on both sides. */
const doorways: Area[] = ROOMS.flatMap((r) => r.openings.filter((o) => o.leadsTo).map(({ side, from, to }): Area => {
  const a = from + FROM_JAMB, b = to - FROM_JAMB, reach = WALL + FROM_WALL
  return {
    N: [r.x + a, r.z - reach, r.x + b, r.z + FROM_WALL],
    S: [r.x + a, r.z + r.d - FROM_WALL, r.x + b, r.z + r.d + reach],
    W: [r.x - reach, r.z + a, r.x + FROM_WALL, r.z + b],
    E: [r.x + r.w - FROM_WALL, r.z + a, r.x + r.w + reach, r.z + b],
  }[side] as Area
}))
const floor = [...insides, ...doorways]

const body = (x: number, z: number): [number, number][] =>
  [[x - BODY, z - BODY], [x + BODY, z - BODY], [x + BODY, z + BODY], [x - BODY, z + BODY]]

export function canStand(x: number, z: number, fromX: number, fromZ: number, items: Item[]) {
  if (!floor.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)) return false
  return items.every((i) => {
    if (CATALOGUE[i.type].flat) return true
    const r = roomById(i.room), c = corners({ ...i, x: i.x + r.x, z: i.z + r.z })
    // furniture dropped on top of the viewer must not trap them
    return !overlaps(body(x, z), c) || overlaps(body(fromX, fromZ), c)
  })
}

/** The room at this point. Half of each wall counts as part of the room beside it. */
export const roomAt = (x: number, z: number): RoomPlan | undefined =>
  ROOMS.find((r) => x >= r.x - WALL / 2 && x <= r.x + r.w + WALL / 2 && z >= r.z - WALL / 2 && z <= r.z + r.d + WALL / 2)
