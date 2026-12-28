import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { CATALOGUE, WALL_COLORS, type FloorId, type ItemType, type Level } from './data/catalogue'
import { LIVING, windowSpot } from './data/flat'
import { findSpot, placeInRoom } from './lib/layout'

export interface Item { id: string; type: ItemType; level: Level; color: string; x: number; z: number; rot: number }
export interface Design { items: Item[]; wall: string; floor: FloorId }
export type View = 'overview' | 'walk'

const make = (type: ItemType, x: number, z: number, rot: number, color = 0): Item => ({
  id: type, type, level: 'comfort', color: CATALOGUE[type].colors[color], x, z, rot,
})
export const STARTER: Design = {
  wall: WALL_COLORS[0],
  floor: 'oak',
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
  budget: number
  city: string
  /** Apply a change as one undo step. */
  edit: (fn: (d: Design) => Design) => void
  update: (id: string, patch: Partial<Item>) => void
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
  set: (patch: Partial<Pick<State, 'view' | 'budget' | 'city'>>) => void
}

let beforeDrag: Design | null = null
const patchItem = (d: Design, id: string, patch: Partial<Item>): Design => ({
  ...d, items: d.items.map((i) => (i.id === id ? { ...i, ...patch } : i)),
})
const keepSelected = (d: Design, id: string | null) => (d.items.some((i) => i.id === id) ? id : null)

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      design: STARTER, past: [], future: [], selected: null, dragging: false,
      view: 'overview', budget: 250000, city: 'Hyderabad',

      edit: (fn) => set((s) => {
        const design = fn(s.design)
        return design === s.design ? s : { design, past: [...s.past.slice(-49), s.design], future: [] }
      }),
      update: (id, patch) => get().edit((d) => patchItem(d, id, patch)),
      add: (type) => {
        const spot = findSpot(LIVING, type, get().design.items), id = crypto.randomUUID()
        get().edit((d) => ({ ...d, items: [...d.items, { id, type, level: 'comfort', color: CATALOGUE[type].colors[0], ...spot }] }))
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
        get().update(id, { rot, ...placeInRoom(LIVING, { ...item, rot }, item.x, item.z, 0) })
      },

      // A whole drag is a single undo step.
      startDrag: (id) => { beforeDrag = get().design; set({ selected: id, dragging: true }) },
      dragTo: (x, z) => set((s) => {
        const item = s.design.items.find((i) => i.id === s.selected)
        if (!s.dragging || !item || CATALOGUE[item.type].atWindow) return s
        return { design: patchItem(s.design, item.id, placeInRoom(LIVING, item, x, z)) }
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
      select: (selected) => set({ selected }),
      set: (patch) => set(patch),
    }),
    {
      name: 'housescape-room',
      version: 2, // raise it when the room changes: saved furniture would no longer fit
      partialize: ({ design, budget, city }) => ({ design, budget, city }),
      migrate: (saved) => {
        const { budget, city } = saved as Pick<State, 'budget' | 'city'>
        return { design: STARTER, budget, city }
      },
    },
  ),
)
