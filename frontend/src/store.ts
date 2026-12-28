import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useShallow } from 'zustand/react/shallow'
import { CATALOGUE, WALL_COLORS, type FloorId, type ItemType, type Level } from './data/catalogue'
import { FURNISHED, LIVING, roomById, windowSpot } from './data/flat'
import { findSpot, placeInRoom } from './lib/layout'

/** x and z are measured from the corner of the item's room. */
export interface Item { id: string; room: string; type: ItemType; level: Level; color: string; x: number; z: number; rot: number }
export interface Finish { wall: string; floor: FloorId }
export interface Design { items: Item[]; finishes: Record<string, Finish> }
export type View = 'flat' | 'room' | 'walk'

const make = (type: ItemType, x: number, z: number, rot: number, color = 0): Item => ({
  id: `living-${type}`, room: 'living', type, level: 'comfort', color: CATALOGUE[type].colors[color], x, z, rot,
})
export const STARTER: Design = {
  finishes: Object.fromEntries(FURNISHED.map((r) => [r.id, { wall: WALL_COLORS[0], floor: 'oak' }])),
  items: [
    make('sofa', 0.425, 2.05, 90),
    make('armchair', 1.9, 0.65, 0, 1),
    make('coffeeTable', 1.6, 2.15, 90),
    make('tvUnit', 3.8, 1.5, -90),
    make('bookshelf', 2.35, 4.25, 180),
    make('rug', 1.65, 2.1, 90),
    make('lamp', 0.25, 0.6, 0),
    make('plant', 3.7, 0.35, 0),
    { ...make('curtains', 0, 0, 0), ...windowSpot(LIVING, CATALOGUE.curtains.size) },
  ],
}

interface State {
  design: Design
  past: Design[]
  future: Design[]
  selected: string | null
  dragging: boolean
  view: View
  /** The room that the panel edits. */
  room: string
  /** Counts the times a room was picked by hand, so that the walk view knows when to move there. */
  visits: number
  budget: number
  city: string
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
  set: (patch: Partial<Pick<State, 'view' | 'budget' | 'city' | 'room'>>) => void
}

let beforeDrag: Design | null = null
const patchItem = (d: Design, id: string, patch: Partial<Item>): Design => ({
  ...d, items: d.items.map((i) => (i.id === id ? { ...i, ...patch } : i)),
})
const keepSelected = (d: Design, id: string | null) => (d.items.some((i) => i.id === id) ? id : null)
export const itemsIn = (items: Item[], room: string) => items.filter((i) => i.room === room)

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      design: STARTER, past: [], future: [], selected: null, dragging: false,
      view: 'room', room: LIVING.id, visits: 0, budget: 800000, city: 'Hyderabad',

      edit: (fn) => set((s) => {
        const design = fn(s.design)
        return design === s.design ? s : { design, past: [...s.past.slice(-49), s.design], future: [] }
      }),
      update: (id, patch) => get().edit((d) => patchItem(d, id, patch)),
      finish: (patch) => get().edit((d) => {
        const { room } = get()
        return { ...d, finishes: { ...d.finishes, [room]: { ...d.finishes[room], ...patch } } }
      }),
      add: (type) => {
        const { room, design } = get(), id = crypto.randomUUID()
        const spot = findSpot(roomById(room), type, itemsIn(design.items, room))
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
        get().update(id, { rot, ...placeInRoom(roomById(item.room), { ...item, rot }, item.x, item.z, 0) })
      },

      // A whole drag is a single undo step.
      startDrag: (id) => { beforeDrag = get().design; get().select(id); set({ dragging: true }) },
      dragTo: (x, z) => set((s) => {
        const item = s.design.items.find((i) => i.id === s.selected)
        if (!s.dragging || !item || CATALOGUE[item.type].atWindow) return s
        return { design: patchItem(s.design, item.id, placeInRoom(roomById(item.room), item, x, z)) }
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
      reset: () => { get().edit(() => STARTER); set({ selected: null }) },
      select: (selected) => set((s) => ({ selected, room: s.design.items.find((i) => i.id === selected)?.room ?? s.room })),
      pickRoom: (room) => set((s) => ({ room, selected: null, visits: s.visits + 1 })),
      set: (patch) => set(patch),
    }),
    {
      name: 'housescape-room',
      version: 3, // raise it when the flat changes: saved furniture would no longer fit
      partialize: ({ design, budget, city }) => ({ design, budget, city }),
      migrate: (saved) => ({ design: STARTER, city: (saved as Pick<State, 'city'>).city }), // older budgets were for one room
    },
  ),
)

/** The items of one room. Only changes when one of them does. */
export const useRoomItems = (room: string) => useStore(useShallow((s) => itemsIn(s.design.items, room)))
