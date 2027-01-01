// What the browser keeps, and for whom. Needs its storage, so it is set up before the stores are loaded.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import second from '../../shared/second-flat.json'
import type { RoomPlan } from './data/flat'

const fakeStorage = () => {
  const kept = new Map<string, string>()
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k), clear: () => kept.clear() }
}
vi.stubGlobal('localStorage', fakeStorage())
vi.stubGlobal('sessionStorage', fakeStorage())
vi.stubGlobal('window', { localStorage }) // where zustand looks
const { usePlanDraft } = await import('./lib/planDraft')
const { setScale } = await import('./lib/planEdits')
const { remembered } = await import('./lib/jobs')
const { emptyDesign, forgetOwnHome, showsOwnHome, useStore } = await import('./store')
const { STARTER } = await import('./data/starterDesign')

const SECOND = second.rooms as RoomPlan[], READ = { rooms: SECOND, notes: [], scale_known: false }
const plan = () => usePlanDraft.getState()

describe('the plan that is being corrected', () => {
  beforeEach(() => plan().clear())

  it('stays until the next one has been read', () => {
    plan().setNext('first'); plan().start(READ)
    const before = plan().draft
    plan().setNext('second') // being read, or refused
    expect([plan().draft, plan().picture]).toEqual([before, 'first'])
    plan().start(READ)
    expect([plan().picture, localStorage.getItem('housescape-plan-picture'), localStorage.getItem('housescape-plan-next')]).toEqual(['second', 'second', null])
  })
  it('has guessed sizes again when the scale is undone', () => {
    plan().start(READ)
    plan().edit(setScale(plan().draft!, 'bedroom1', 'w', 4)!, true); expect(plan().scaleKnown).toBe(true)
    plan().edit(plan().draft!); expect(plan().scaleKnown).toBe(true)
    plan().undo(); expect(plan().scaleKnown).toBe(true)
    plan().undo(); expect(plan().scaleKnown).toBe(false)
  })
})

describe('signing out', () => {
  const kept = () => JSON.parse(localStorage.getItem('housescape-room')!).state
  it('removes the home of the user from the browser', () => {
    useStore.getState().edit(() => emptyDesign(SECOND)); useStore.getState().set({ budget: 123 })
    expect(showsOwnHome()).toBe(true)
    forgetOwnHome()
    expect(useStore.getState()).toMatchObject({ design: STARTER, past: [], project: null })
    expect(kept()).toMatchObject({ design: STARTER, budget: 800000 })
  })
  it('keeps work on the sample flat, but not its project', () => {
    const mine = { ...STARTER, items: STARTER.items.slice(1) }
    useStore.getState().edit(() => mine); useStore.getState().set({ project: { id: '1', name: 'Mine' } })
    forgetOwnHome()
    expect(kept()).toMatchObject({ design: mine, project: null })
  })
})

describe('requests that the browser remembers', () => {
  const keep = (kind: string, base: unknown) => localStorage.setItem(`housescape-job-${kind}`, JSON.stringify({ id: '1', base }))
  it('drops those from before designs had their own plan', () => {
    keep('edit', { items: [], finishes: {} }); expect(remembered('edit')).toBe(null)
    expect(localStorage.getItem('housescape-job-edit')).toBe(null)
  })
  it('keeps the others', () => {
    keep('edit', STARTER); expect(remembered('edit')).toMatchObject({ id: '1' })
    keep('plan', null); expect(remembered('plan')).toMatchObject({ id: '1' })
  })
})
