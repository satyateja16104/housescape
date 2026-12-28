import cases from '../../shared/layout-cases.json'
import { beforeEach, describe, expect, it } from 'vitest'
import { CATALOGUE, ITEM_TYPES } from './data/catalogue'
import { LIVING, roomById, windowSpot } from './data/flat'
import { cityFactor, inr, itemPrice, paintPrice, totalPrice } from './lib/cost'
import { corners, findIssues, findSpot, findWalkwayIssues, placeInRoom } from './lib/layout'
import { STARTER, useStore, type Item } from './store'

const item = (type: Item['type'], x: number, z: number, rot = 0, id: string = type): Item =>
  ({ id, type, level: 'comfort', color: '#fff', x, z, rot })
const s = () => useStore.getState()

describe('cost', () => {
  it('applies the city factor only to made-to-order work', () => {
    expect(itemPrice({ type: 'tvUnit', level: 'comfort' }, 'Mumbai')).toBe(60000)
    expect(itemPrice({ type: 'sofa', level: 'comfort' }, 'Mumbai')).toBe(55000)
    expect(paintPrice(LIVING, 'Mumbai')).toBeGreaterThan(paintPrice(LIVING, 'Hyderabad'))
  })
  it('uses the average for cities it does not know', () => {
    expect(cityFactor('  delhi ')).toEqual({ factor: 1.2, known: true })
    expect(cityFactor('Jaipur')).toEqual({ factor: 1, known: false })
  })
  it('totals items and paint', () => {
    expect(totalPrice(LIVING, [], 'Pune')).toBe(paintPrice(LIVING, 'Pune'))
    expect(totalPrice(LIVING, [item('sofa', 0, 0), item('rug', 0, 0)], 'Pune')).toBe(64000 + paintPrice(LIVING, 'Pune'))
  })
  it('formats in Indian style', () => expect(inr(1234567)).toBe('₹12,34,567'))
})

describe('layout', () => {
  it('rotates the footprint the same way as the 3D view', () => {
    const c = corners(item('sofa', 1, 2, 90)) // width now runs along z
    expect(Math.max(...c.map((p) => p[0]))).toBeCloseTo(1.425)
    expect(Math.max(...c.map((p) => p[1]))).toBeCloseTo(3.05)
    expect(c[0][0]).toBeCloseTo(0.575) // the back faces the left wall
  })
  it('starts with a layout that has no problems', () => expect(findIssues(LIVING, STARTER.items)).toEqual({}))
  it('reports overlaps on both items, but not for rugs', () => {
    const r = findIssues(LIVING, [item('sofa', 1.5, 1.5), item('coffeeTable', 1.5, 1.8), item('rug', 1.5, 1.5)])
    expect(Object.keys(r).sort()).toEqual(['coffeeTable', 'sofa'])
  })
  it('lets items touch', () => expect(findIssues(LIVING, [item('armchair', 1, 1, 0, 'a'), item('armchair', 1.8, 1, 0, 'b')])).toEqual({}))
  it('finds overlap at an angle that a bounding box would get wrong', () => {
    expect(findIssues(LIVING, [item('armchair', 1, 1, 45, 'a'), item('armchair', 1.85, 1.85, 45, 'b')])).toEqual({})
  })
  it('protects the door and the way through', () => {
    expect(findIssues(LIVING, [item('plant', 3, 3)]).plant).toEqual(['Blocks the main door'])
    expect(findIssues(LIVING, [item('plant', 0.5, 3.7)]).plant).toEqual(['Blocks the way to the dining area'])
  })
  // backend/tests runs the same cases, so the two versions of the rules cannot drift apart
  it.each(cases)('agrees with the shared case: $name', (c) => {
    const room = roomById(c.room)
    const items = c.items.map(([type, x, z, rot]) => item(type as Item['type'], x as number, z as number, rot as number))
    expect(findIssues(room, items)).toEqual(c.issues)
    expect(findWalkwayIssues(room, items)).toEqual({ unreachable: c.unreachable, blocked: c.blocked })
  })
  it('hangs curtains at the window', () => { // the same numbers as backend/tests/test_flat.py
    const spots = ['living', 'bedroom1', 'dining', 'kitchen'].map((id) => windowSpot(roomById(id), CATALOGUE.curtains.size))
    const expected = [[1.9, 0.08, 0], [0.08, 1.8, 90], [3.92, 1.3, 270]]
    expected.forEach(([x, z, rot], n) => {
      expect(spots[n]!.x).toBeCloseTo(x); expect(spots[n]!.z).toBeCloseTo(z); expect(spots[n]!.rot).toBe(rot)
    })
    expect(spots[3]).toBeNull()
  })
  it('keeps items inside the room', () => {
    for (const rot of [0, 15, 45, 90, 200])
      for (const [x, z] of [[-5, -5], [9, 9], [1.8, 2]]) {
        const p = placeInRoom(LIVING, item('sofa', 0, 0, rot), x, z)
        for (const [cx, cz] of corners(item('sofa', p.x, p.z, rot))) {
          expect(cx).toBeGreaterThan(-1e-6); expect(cx).toBeLessThan(LIVING.w + 1e-6)
          expect(cz).toBeGreaterThan(-1e-6); expect(cz).toBeLessThan(LIVING.d + 1e-6)
        }
      }
  })
  it('finds a free spot in an empty room for every item', () => {
    for (const type of ITEM_TYPES) expect(findIssues(LIVING, [{ ...item(type, 0, 0), ...findSpot(LIVING, type, []) }])).toEqual({})
  })
})

describe('store', () => {
  beforeEach(() => useStore.setState({ design: STARTER, past: [], future: [], selected: null, dragging: false }))

  it('undoes and redoes add and remove', () => {
    s().add('sideTable')
    expect(s().design.items).toHaveLength(STARTER.items.length + 1)
    s().undo(); expect(s().design).toBe(STARTER); expect(s().selected).toBeNull()
    s().redo(); expect(s().design.items).toHaveLength(STARTER.items.length + 1)
  })
  it('treats a drag as one undo step', () => {
    s().startDrag('coffeeTable')
    for (let i = 0; i < 20; i++) s().dragTo(1.5 + i / 50, 1.5)
    s().endDrag()
    expect(s().past).toHaveLength(1)
    s().undo(); expect(s().design).toBe(STARTER)
  })
  it('adds no undo step for a plain click', () => {
    s().startDrag('sofa'); s().endDrag()
    expect(s().past).toHaveLength(0)
  })
  it('does not move fixed items', () => {
    s().startDrag('curtains'); s().dragTo(2, 2); s().endDrag(); s().rotate('curtains', 90)
    expect(s().design).toBe(STARTER)
  })
  it('clears redo after a new edit', () => {
    s().rotate('sofa', 90); s().undo(); s().rotate('sofa', 15)
    expect(s().future).toHaveLength(0)
  })
})
