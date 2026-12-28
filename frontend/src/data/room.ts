// The data is in shared/room.json because the backend reads it too.
import data from '../../../shared/room.json'

export interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface Opening { from: number; to: number; sill: number; head: number; type: 'window' | 'door' }
export interface Wall { side: 'N' | 'S' | 'E' | 'W'; from: number; to: number; openings: Opening[] }

export const ROOM = data.room
export const WALLS = data.walls as Wall[]
/** Floor that must stay free of furniture: the main door first, then the way to the dining area. */
export const KEEP_CLEAR: { label: string; rect: Rect }[] = data.keepClear
/** The main door, on the E wall. */
export const MAIN_DOOR = WALLS.flatMap((w) => w.openings).find((o) => o.type === 'door')!
export const WALKWAY = data.walkway

export const WALL_AREA = WALLS.reduce(
  (sum, w) => sum + (w.to - w.from) * ROOM.h - w.openings.reduce((o, p) => o + (p.to - p.from) * (p.head - p.sill), 0),
  0,
)
