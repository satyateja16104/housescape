import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { useShallow } from 'zustand/react/shallow'
import { CATALOGUE, FLOORS, WALL_COLORS, type FloorId, type ItemType, type Level } from './data/catalogue'
import { isFurnished, SAMPLE_ROOMS, type RoomPlan } from './data/flat'
import { STARTER } from './data/starterDesign'
import { findSpot, placeInRoom } from './lib/layout'
import { SHARED_CODE } from './lib/share'

/** x and z are measured from the corner of the item's room. */
export interface Item { id: string; room: string; type: ItemType; level: Level; color: string; x: number; z: number; rot: number }
export interface Finish { wall: string; floor: FloorId }
/** `rooms` is the plan of the flat. Only rooms with furniture have a finish. */
export interface Design { items: Item[]; finishes: Record<string, Finish>; rooms: RoomPlan[] }
export type View = 'flat' | 'room' | 'walk'

interface State {
  design: Design
  past: Design[]
  future: Design[]
  selected: string | null
  dragging: boolean
  view: View
  /** The room that the panel edits. It may be of another flat: use currentRoom. */
  room: string
  /** Counts the times a room was picked by hand, so that the walk view knows when to move there. */
  visits: number
  budget: number
  city: string
  /** The saved project that the design belongs to. New versions go there. */
  project: { id: string; name: string } | null
  /** Apply a change as one undo step. */
  edit: (fn: (d: Design) => Design) => void
  update: (id: string, patch: Partial<Item>) => void
  finish: (patch: Partial<Finish>) => void
  add: (type: ItemType) => void
  remove: (id: string) => void
  rotate: (id: string, by: number) => void
  startDrag: (id: string) => void
  dragTo: (x: number, z: number) => void
  endDrag: () => void
  undo: () => void
  redo: () => void
  reset: () => void
  select: (id: string | null) => void
  pickRoom: (room: string) => void
  set: (patch: Partial<Pick<State, 'view' | 'budget' | 'city' | 'room' | 'project'>>) => void
}

/** Someone else's design must not replace the visitor's own in the browser. */
const nowhere = createJSONStorage(() => ({ getItem: () => null, setItem: () => {}, removeItem: () => {} }))

/** What a new visitor, and the demo, start with. */
const FRESH = {
  design: STARTER, past: [], future: [], selected: null, dragging: false,
  view: 'flat', room: '', visits: 0, budget: 800000, city: 'Hyderabad', project: null,
} satisfies Partial<State>

const sameFields = <T,>(a: T, b: T, keys: (keyof T)[]) => keys.every((k) => a[k] === b[k])
/** Also true for a copy from the database, which has its keys in another order. */
const samePlan = (a: RoomPlan[], b: RoomPlan[]) =>
  a === b || (a.length === b.length && a.every((r, n) => sameFields(r, b[n], ['id', 'kind', 'name', 'x', 'z', 'w', 'd'])
    && r.openings.length === b[n].openings.length
    && r.openings.every((o, i) => sameFields(o, b[n].openings[i], ['side', 'from', 'to', 'sill', 'head', 'type', 'leadsTo']))))

let beforeDrag: Design | null = null
const patchItem = (d: Design, id: string, patch: Partial<Item>): Design => ({
  ...d, items: d.items.map((i) => (i.id === id ? { ...i, ...patch } : i)),
})
const keepSelected = (d: Design, id: string | null) => (d.items.some((i) => i.id === id) ? id : null)
/** The picked room, or the first one that gets furniture. */
export const currentRoom = ({ design: { rooms }, room }: Pick<State, 'design' | 'room'>) =>
  rooms.find((r) => r.id === room && isFurnished(r)) ?? rooms.find(isFurnished)!
const roomOf = (d: Design, item: Item) => d.rooms.find((r) => r.id === item.room)!
/** The same flat without furniture. */
export const emptyDesign = (rooms: RoomPlan[]): Design => ({
  finishes: Object.fromEntries(rooms.filter(isFurnished).map((r) => [r.id, { wall: WALL_COLORS[0], floor: FLOORS[0].id }])), items: [], rooms,
})
export const itemsIn = (items: Item[], room: string) => items.filter((i) => i.room === room)

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...FRESH,

      edit: (fn) => set((s) => {
        const next = fn(s.design)
        // the same list for the same flat, so that the camera stays where it is
        const design = next.rooms !== s.design.rooms && samePlan(next.rooms, s.design.rooms) ? { ...next, rooms: s.design.rooms } : next
        return design === s.design ? s : { design, past: [...s.past.slice(-49), s.design], future: [] }
      }),
      update: (id, patch) => get().edit((d) => patchItem(d, id, patch)),
      finish: (patch) => get().edit((d) => {
        const room = currentRoom(get()).id
        return { ...d, finishes: { ...d.finishes, [room]: { ...d.finishes[room], ...patch } } }
      }),
      add: (type) => {
        const { design } = get(), plan = currentRoom(get()), room = plan.id, id = crypto.randomUUID()
        const spot = findSpot(plan, type, itemsIn(design.items, room), design.rooms)
        get().edit((d) => ({ ...d, items: [...d.items, { id, room, type, level: 'comfort', color: CATALOGUE[type].colors[0], ...spot }] }))
        set({ selected: id })
      },
      remove: (id) => {
        get().edit((d) => ({ ...d, items: d.items.filter((i) => i.id !== id) }))
        set((s) => ({ selected: keepSelected(s.design, s.selected) }))
      },
      rotate: (id, by) => {
        const item = get().design.items.find((i) => i.id === id)
        if (!item || CATALOGUE[item.type].atWindow) return
        const rot = (((item.rot + by) % 360) + 360) % 360
        get().update(id, { rot, ...placeInRoom(roomOf(get().design, item), { ...item, rot }, item.x, item.z, 0) })
      },

      // A whole drag is a single undo step.
      startDrag: (id) => { beforeDrag = get().design; get().select(id); set({ dragging: true }) },
      dragTo: (x, z) => set((s) => {
        const item = s.design.items.find((i) => i.id === s.selected)
        if (!s.dragging || !item || CATALOGUE[item.type].atWindow) return s
        return { design: patchItem(s.design, item.id, placeInRoom(roomOf(s.design, item), item, x, z)) }
      }),
      endDrag: () => set((s) => {
        if (!s.dragging) return s
        const before = beforeDrag
        beforeDrag = null
        return before && before !== s.design
          ? { dragging: false, past: [...s.past.slice(-49), before], future: [] }
          : { dragging: false }
      }),

      undo: () => set((s) => {
        const design = s.past.at(-1)
        return design && !s.dragging
          ? { design, past: s.past.slice(0, -1), future: [s.design, ...s.future], selected: keepSelected(design, s.selected) } : s
      }),
      redo: () => set((s) => {
        const [design, ...future] = s.future
        return design && !s.dragging
          ? { design, future, past: [...s.past, s.design], selected: keepSelected(design, s.selected) } : s
      }),
      reset: () => { get().edit((d) => (samePlan(d.rooms, SAMPLE_ROOMS) ? STARTER : emptyDesign(d.rooms))); set({ selected: null }) },
      select: (selected) => set((s) => ({ selected, room: s.design.items.find((i) => i.id === selected)?.room ?? s.room })),
      pickRoom: (room) => set((s) => ({ room, selected: null, visits: s.visits + 1 })),
      set: (patch) => set(patch),
    }),
    {
      name: 'housescape-room',
      ...(SHARED_CODE && { storage: nowhere }),
      version: 5, // raise it when the sample flat changes: saved furniture would no longer fit
      partialize: ({ design, budget, city, project }) => ({ design, budget, city, project }),
      migrate: (old, version) => {
        const saved = old as Pick<State, 'design' | 'budget' | 'city' | 'project'>
        if (version === 4) return { ...saved, design: { ...saved.design, rooms: SAMPLE_ROOMS } } // there was only one flat
        return { design: STARTER, city: saved.city } // older budgets were for one room
      },
    },
  ),
)

let inDemo = false
/** The demo starts from the sample home and stores nothing, so the user's own design in this browser is safe.
 * Leaving the demo brings that design back. */
export function showDemo(on: boolean) {
  if (on === inDemo) return
  inDemo = on
  if (on) useStore.persist.setOptions({ storage: nowhere })
  useStore.setState(FRESH)
  if (on) return
  useStore.persist.setOptions({ storage: createJSONStorage(() => localStorage) })
  void useStore.persist.rehydrate()
}

/** Whether the design on screen shows a home of the user, and not the sample flat. */
export const showsOwnHome = () => !samePlan(useStore.getState().design.rooms, SAMPLE_ROOMS)

/** When the user signs out: the next one may not see their home. Work on the sample flat stays. */
export const forgetOwnHome = () => useStore.setState(showsOwnHome() ? FRESH : { project: null }) // the next user has other projects

/** The items of one room. Only changes when one of them does. */
export const useRoomItems = (room: string) => useStore(useShallow((s) => itemsIn(s.design.items, room)))
