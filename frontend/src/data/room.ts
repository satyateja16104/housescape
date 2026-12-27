// Living room of the sample 2BHK. Metres; x runs right, z runs down the plan,
// origin at the inner top-left corner. Sizes come from the measured floor plan.
export interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface Opening { from: number; to: number; sill: number; head: number; type: 'window' | 'door' }
export interface Wall { side: 'N' | 'S' | 'E' | 'W'; from: number; to: number; openings: Opening[] }

export const ROOM = { name: 'Living room', w: 3.675, d: 4.06, h: 2.85, wall: 0.12 }

export const WALLS: Wall[] = [
  { side: 'N', from: 0, to: 3.675, openings: [{ from: 0.675, to: 2.475, sill: 0.9, head: 2.1, type: 'window' }] },
  { side: 'W', from: 0, to: 3.14, openings: [] },
  { side: 'E', from: 0, to: 4.06, openings: [{ from: 2.56, to: 3.76, sill: 0, head: 2.1, type: 'door' }] },
  { side: 'S', from: 1.6, to: 3.675, openings: [] },
]

// Floor that must stay free of furniture.
export const KEEP_CLEAR: { label: string; rect: Rect }[] = [
  { label: 'Blocks the main door', rect: { x0: 2.475, z0: 2.56, x1: 3.675, z1: 3.76 } },
  { label: 'Blocks the way to the dining area', rect: { x0: 0, z0: 3.3, x1: 1.6, z1: 4.06 } },
]

export const WALL_AREA = WALLS.reduce(
  (sum, w) => sum + (w.to - w.from) * ROOM.h - w.openings.reduce((o, p) => o + (p.to - p.from) * (p.head - p.sill), 0),
  0,
)
