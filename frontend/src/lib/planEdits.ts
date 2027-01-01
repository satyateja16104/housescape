// Corrections to a floor plan that was read from a picture. What is allowed is checked by the backend (plan_checks.py).
import { OPENING_WIDTHS, ROOM_SIZE, WALL, type Opening, type RoomPlan, type Side } from '../data/flat'

export type DraftRoom = Omit<RoomPlan, 'id' | 'openings'> & { key: string }
/** Each opening is here once, and `from` and `to` are measured in the flat, so a moved wall leaves it where it is. */
export interface DraftOpening { key: string; type: Opening['type']; room: string; side: Side; leadsTo?: string; from: number; to: number }
export interface Draft { rooms: DraftRoom[]; openings: DraftOpening[] }

export const OPPOSITE: Record<Side, Side> = { N: 'S', S: 'N', E: 'W', W: 'E' }
export const SIDES: Side[] = ['N', 'E', 'S', 'W']
const NEAR = 0.02 // metres; plans are measured in centimetres
const SNAP = 0.2 // metres
const NEW_WIDTHS = { door: 0.9, gap: 1.2, window: 1.5 }
const NEW_ROOM = 1.2 // metres; most rooms that were missed are passages

const cm = (metres: number) => Math.round(metres * 100) / 100
const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)
/** Walls at the top and bottom run along x. */
export const runsAlongX = (side: Side) => side === 'N' || side === 'S'
export const wallAt = (r: DraftRoom, side: Side) => ({ N: r.z, S: r.z + r.d, W: r.x, E: r.x + r.w })[side]
const along = (r: DraftRoom, side: Side): [number, number] => (runsAlongX(side) ? [r.x, r.x + r.w] : [r.z, r.z + r.d])
const outwards = (side: Side) => (side === 'S' || side === 'E' ? 1 : -1)
export const roomWith = (draft: Draft, key: string) => draft.rooms.find((r) => r.key === key)

const overlap = (p: [number, number], q: [number, number]) => Math.min(p[1], q[1]) - Math.max(p[0], q[0])

/** The part of the wall at this side of `a` that `b` is behind, or null. */
function shared(a: DraftRoom, side: Side, b: DraftRoom): [number, number] | null {
  if (Math.abs(wallAt(a, side) + outwards(side) * WALL - wallAt(b, OPPOSITE[side])) > NEAR) return null
  const [p, q] = [along(a, side), along(b, side)], from = Math.max(p[0], q[0]), to = Math.min(p[1], q[1])
  return to > from ? [from, to] : null
}

/** The rooms behind the walls of a room, where a door fits. */
export const neighbours = (draft: Draft, key: string): { room: DraftRoom; side: Side }[] => {
  const a = roomWith(draft, key)!
  return SIDES.flatMap((side) => draft.rooms.flatMap((room) => {
    const part = room !== a && shared(a, side, room)
    return part && part[1] - part[0] >= OPENING_WIDTHS.door[0] ? [{ room, side }] : []
  }))
}

export function toDraft(rooms: RoomPlan[]): Draft {
  const order = rooms.map((r) => r.id)
  return {
    rooms: rooms.map(({ id, name, kind, x, z, w, d }) => ({ key: id, name, kind, x, z, w, d })),
    openings: rooms.flatMap((r, n) => r.openings.flatMap(({ type, side, from, to, leadsTo }, i) => {
      if (leadsTo && order.indexOf(leadsTo) < n) return [] // the other room has it
      const corner = runsAlongX(side) ? r.x : r.z
      return [{ key: `${r.id}-${i}`, type, room: r.id, side, leadsTo, from: cm(from + corner), to: cm(to + corner) }]
    })),
  }
}

/** Where an opening ends up on its wall, or null if there is no room for it any more. */
export function spanOf(draft: Draft, o: DraftOpening): [number, number] | null {
  const room = roomWith(draft, o.room)!, other = o.leadsTo && roomWith(draft, o.leadsTo)
  const part = other ? shared(room, o.side, other) : along(room, o.side)
  const [smallest, largest] = OPENING_WIDTHS[o.type]
  if (!part || part[1] - part[0] < smallest - 1e-6) return null
  const width = clamp(o.to - o.from, smallest, Math.min(largest, part[1] - part[0]))
  const from = clamp((o.from + o.to - width) / 2, part[0], part[1] - width)
  return [cm(from), cm(from + width)]
}

/** The corrected plan. The backend adds the heights and the order of the openings. Its rooms are in the same order as the draft's. */
export function fromDraft(draft: Draft): RoomPlan[] {
  const left = Math.min(...draft.rooms.map((r) => r.x)), top = Math.min(...draft.rooms.map((r) => r.z)), counts: Record<string, number> = {}
  const rooms = new Map(draft.rooms.map(({ key, name, kind, x, z, w, d }): [string, RoomPlan] => {
    counts[kind] = (counts[kind] ?? 0) + 1
    return [key, { id: kind + counts[kind], kind, name: name.trim() || 'Room', x: cm(x - left), z: cm(z - top), w: cm(w), d: cm(d), openings: [] }]
  }))
  for (const o of draft.openings) {
    const span = spanOf(draft, o)
    if (!span) continue
    const put = (key: string, side: Side, leadsTo?: string) => {
      const r = rooms.get(key)!, corner = runsAlongX(side) ? r.x + left : r.z + top
      r.openings.push({ side, from: cm(span[0] - corner), to: cm(span[1] - corner), sill: 0, head: 0, type: o.type, ...(leadsTo && { leadsTo: rooms.get(leadsTo)!.id }) })
    }
    put(o.room, o.side, o.leadsTo)
    if (o.leadsTo) put(o.leadsTo, OPPOSITE[o.side], o.room)
  }
  return [...rooms.values()]
}

/** The rooms that a wall belongs to, each with the side that it is on. */
function roomsAt(draft: Draft, key: string, side: Side): Map<string, Side> {
  const found = new Map<string, Side>([[key, side]])
  for (const [k, s] of found) { // also visits what is added on the way
    for (const r of draft.rooms) if (!found.has(r.key) && shared(roomWith(draft, k)!, s, r)) found.set(r.key, OPPOSITE[s])
  }
  return found
}

/** Moves a wall to the right or down by `by` metres, for every room that it belongs to. Stops where a room would get too small. */
export function moveWall(draft: Draft, key: string, side: Side, by: number): Draft {
  const moving = roomsAt(draft, key, side)
  const size = runsAlongX(side) ? 'd' : 'w', corner = runsAlongX(side) ? 'z' : 'x'
  for (const [k, s] of moving) {
    const now = roomWith(draft, k)![size]
    by = outwards(s) > 0 ? clamp(by, ROOM_SIZE[0] - now, ROOM_SIZE[1] - now) : clamp(by, now - ROOM_SIZE[1], now - ROOM_SIZE[0])
  }
  by = cm(by)
  return {
    ...draft,
    rooms: draft.rooms.map((r) => {
      const s = moving.get(r.key)
      if (!s) return r
      return outwards(s) > 0 ? { ...r, [size]: cm(r[size] + by) } : { ...r, [corner]: cm(r[corner] + by), [size]: cm(r[size] - by) }
    }),
  }
}

/** How far a dragged wall should go: if it is close to another room, until it touches that room or is in line with it. */
export function snapWall(draft: Draft, key: string, side: Side, by: number): number {
  const room = roomWith(draft, key)!, from = wallAt(room, side), moving = roomsAt(draft, key, side)
  const others = draft.rooms.filter((r) => !moving.has(r.key))
  const touching = others.filter((r) => overlap(along(room, side), along(r, side)) > 0).map((r) => wallAt(r, OPPOSITE[side]) - outwards(side) * WALL)
  const close = [...touching, ...others.map((r) => wallAt(r, side))].map((at) => at - from).filter((way) => Math.abs(way) > NEAR && Math.abs(way - by) <= SNAP) // not where it is now
  return close.reduce((best, way) => (Math.abs(way - by) < Math.abs(best - by) ? way : best), close[0] ?? by)
}

/** Resizes the whole flat so that this room gets this size. Walls keep their thickness. Null if a room would get too small or too large. */
export function setScale(draft: Draft, key: string, size: 'w' | 'd', metres: number): Draft | null {
  const factor = (metres + WALL) / (roomWith(draft, key)![size] + WALL)
  const line = (at: number) => cm(at * factor) // of the middle of a wall
  const ends = (from: number, length: number) => {
    const start = line(from - WALL / 2) + WALL / 2
    return [cm(start), cm(line(from + length + WALL / 2) - WALL / 2 - start)]
  }
  const rooms = draft.rooms.map((r) => {
    const [x, w] = ends(r.x, r.w), [z, d] = ends(r.z, r.d)
    return { ...r, x, z, w, d }
  })
  if (rooms.some((r) => Math.min(r.w, r.d) < ROOM_SIZE[0] || Math.max(r.w, r.d) > ROOM_SIZE[1])) return null
  return { rooms, openings: draft.openings.map((o) => ({ ...o, from: line(o.from), to: line(o.to) })) }
}

export const changeRoom = (draft: Draft, key: string, patch: Partial<Pick<DraftRoom, 'name' | 'kind'>>): Draft =>
  ({ ...draft, rooms: draft.rooms.map((r) => (r.key === key ? { ...r, ...patch } : r)) })

export const removeRoom = (draft: Draft, key: string): Draft =>
  ({ rooms: draft.rooms.filter((r) => r.key !== key), openings: draft.openings.filter((o) => o.room !== key && o.leadsTo !== key) })

/** Adds a room behind a wall, as long as that wall. */
export function addRoom(draft: Draft, beside: string, side: Side): { draft: Draft; key: string } {
  const r = roomWith(draft, beside)!, key = crypto.randomUUID(), far = NEW_ROOM + WALL
  const place = {
    N: { x: r.x, z: r.z - far, w: r.w, d: NEW_ROOM }, S: { x: r.x, z: r.z + r.d + WALL, w: r.w, d: NEW_ROOM },
    W: { x: r.x - far, z: r.z, w: NEW_ROOM, d: r.d }, E: { x: r.x + r.w + WALL, z: r.z, w: NEW_ROOM, d: r.d },
  }[side]
  return { key, draft: { ...draft, rooms: [...draft.rooms, { key, name: 'New room', kind: 'other', ...place }] } }
}

/** Puts an opening in the middle of the longest free part of a wall. A door that leads nowhere is the main door, and replaces the last one. */
export function addOpening(draft: Draft, o: Pick<DraftOpening, 'type' | 'room' | 'side' | 'leadsTo'>): { draft: Draft; key: string } {
  const room = roomWith(draft, o.room)!, other = o.leadsTo && roomWith(draft, o.leadsTo)
  const others = o.type === 'door' && !o.leadsTo ? draft.openings.filter((p) => p.type !== 'door' || p.leadsTo) : draft.openings
  const isOn = (p: DraftOpening, wall: string, side: Side) => (p.room === wall && p.side === side) || (p.leadsTo === wall && OPPOSITE[p.side] === side)
  const taken = others.filter((p) => isOn(p, o.room, o.side) || (o.leadsTo && isOn(p, o.leadsTo, OPPOSITE[o.side])))
    .flatMap((p) => { const span = spanOf(draft, p); return span ? [span] : [] }).sort((a, b) => a[0] - b[0])
  const part = (other && shared(room, o.side, other)) || along(room, o.side)
  let [from, to] = [part[0], part[0]], end = part[0] // of the longest free part, and of what is taken so far
  for (const span of [...taken, [part[1], part[1]]]) {
    const until = Math.min(span[0], part[1])
    if (until - end > to - from) [from, to] = [end, until]
    end = Math.max(end, span[1])
  }
  const middle = (from + to) / 2, half = Math.min(NEW_WIDTHS[o.type], Math.max(to - from, OPENING_WIDTHS[o.type][0])) / 2, key = crypto.randomUUID()
  return { key, draft: { ...draft, openings: [...others, { ...o, key, from: middle - half, to: middle + half }] } }
}

/** Moves or resizes an opening. It stays on its wall. */
export const changeOpening = (draft: Draft, key: string, place: { from: number; to: number }): Draft => ({
  ...draft,
  openings: draft.openings.map((o) => {
    if (o.key !== key) return o
    const [from, to] = spanOf(draft, { ...o, ...place }) ?? [o.from, o.to]
    return { ...o, from, to }
  }),
})

/** A door where the picture seems to show a gap, or the other way round. */
export const swapDoorAndGap = (draft: Draft, key: string): Draft =>
  ({ ...draft, openings: draft.openings.map((o) => (o.key === key ? { ...o, type: o.type === 'gap' ? 'door' : 'gap' } : o)) })

export const removeOpening = (draft: Draft, key: string): Draft => ({ ...draft, openings: draft.openings.filter((o) => o.key !== key) })
