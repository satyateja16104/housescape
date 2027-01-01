import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { RoomPlan } from '../data/flat'
import { toDraft, type Draft } from './planEdits'

/** What the backend read from a picture (build_plan in plan_builder.py). `notes` say what it left out. */
export interface ReadPlan { rooms: RoomPlan[]; notes: string[]; scale_known: boolean }

/** What Undo goes back to. */
interface Step { draft: Draft; scaleKnown: boolean }

interface State {
  draft: Draft | null
  past: Step[]
  /** Keys of the room that the panel shows, and of one of its openings. */
  room: string | null
  opening: string | null
  notes: string[]
  /** False until one size is known: the scale is a guess then. */
  scaleKnown: boolean
  /** The picture that the plan is read from, as a data URL. */
  picture: string | null
  /** The picture that is being read now. The plan from before stays until `start`. */
  setNext: (picture: string | null) => void
  /** Begins with a plan that was read from the next picture. */
  start: (plan: ReadPlan) => void
  /** One undo step. */
  edit: (draft: Draft, scaleKnown?: boolean) => void
  /** While something is dragged: no undo step. */
  show: (draft: Draft) => void
  /** Makes the whole drag one undo step. */
  endDrag: (before: Draft) => void
  undo: () => void
  select: (room: string | null, opening?: string | null) => void
  clear: () => void
}

const EMPTY = { draft: null, past: [], room: null, opening: null, notes: [], scaleKnown: true }
const PICTURE = 'housescape-plan-picture', NEXT = 'housescape-plan-next' // stored apart: they are large, and the rest changes all the time
function store(key: string, picture: string | null) {
  localStorage.removeItem(key)
  try { if (picture) localStorage.setItem(key, picture) } catch { /* full: the picture is only gone after a refresh */ }
}
let next = localStorage.getItem(NEXT)

/** The plan that is being corrected. It survives a refresh. */
export const usePlanDraft = create<State>()(
  persist(
    (set, get) => ({
      ...EMPTY,
      picture: localStorage.getItem(PICTURE),
      setNext: (picture) => { next = picture; store(NEXT, picture) },
      start: ({ rooms, notes, scale_known }) => {
        const picture = next
        get().setNext(null)
        store(PICTURE, picture)
        set({ ...EMPTY, draft: toDraft(rooms), notes, scaleKnown: scale_known, picture })
      },
      edit: (draft, scaleKnown) => set((s) => ({ draft, scaleKnown: scaleKnown ?? s.scaleKnown, past: [...s.past.slice(-49), { draft: s.draft!, scaleKnown: s.scaleKnown }] })),
      show: (draft) => set({ draft }),
      endDrag: (before) => set((s) => (s.draft === before ? s : { past: [...s.past.slice(-49), { draft: before, scaleKnown: s.scaleKnown }] })),
      undo: () => set((s) => (s.past.length ? { ...s.past.at(-1)!, past: s.past.slice(0, -1) } : s)),
      select: (room, opening = null) => set({ room, opening }),
      clear: () => { get().setNext(null); store(PICTURE, null); set({ ...EMPTY, picture: null }) },
    }),
    { name: 'housescape-plan', partialize: ({ draft, notes, scaleKnown }) => ({ draft, notes, scaleKnown }) },
  ),
)
