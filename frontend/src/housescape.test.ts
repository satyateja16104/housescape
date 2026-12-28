import cases from '../../shared/layout-cases.json'
import { beforeEach, describe, expect, it } from 'vitest'
import { CATALOGUE, ITEM_TYPES } from './data/catalogue'
import { entries, FURNISHED, LIVING, roomById, ROOMS, windowSpot } from './data/flat'
import { cityFactor, inr, flatPrice, itemPrice, paintPrice, roomPrice } from './lib/cost'
import { findChanges } from './lib/changes'
import { canStand, roomAt } from './lib/walking'
import { corners, findIssues, findSpot, findWalkwayIssues, placeInRoom } from './lib/layout'
import { STARTER } from './data/starterDesign'
import { itemsIn, useStore, type Item } from './store'

const item = (type: Item['type'], x: number, z: number, rot = 0, id: string = type): Item =>
  ({ id, room: 'living', type, level: 'comfort', color: '#fff', x, z, rot })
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
    expect(roomPrice(LIVING, [], 'Pune')).toBe(paintPrice(LIVING, 'Pune'))
    expect(roomPrice(LIVING, [item('sofa', 0, 0), item('rug', 0, 0)], 'Pune')).toBe(64000 + paintPrice(LIVING, 'Pune'))
  })
  it('adds up the furnished rooms, and leaves out the bathrooms', () => {
    const paint = FURNISHED.reduce((sum, r) => sum + paintPrice(r, 'Pune'), 0)
    expect(FURNISHED).toHaveLength(5)
    expect(flatPrice([], 'Pune')).toBe(paint)
    expect(flatPrice([item('sofa', 0, 0), { ...item('rug', 0, 0), room: 'bedroom1' }], 'Pune')).toBe(64000 + paint)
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
  it('starts with a layout that has no problems', () => {
    for (const r of FURNISHED) {
      const items = itemsIn(STARTER.items, r.id)
      expect(items.length).toBeGreaterThan(1)
      expect(findIssues(r, items)).toEqual({}); expect(findWalkwayIssues(r, items)).toEqual({ unreachable: [], blocked: [] })
    }
  })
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
  it('finds a free spot for every item in an empty room of each kind it is for', () => {
    for (const type of ITEM_TYPES) for (const r of FURNISHED.filter((f) => CATALOGUE[type].rooms.includes(f.kind)))
      expect(findIssues(r, [{ ...item(type, 0, 0), ...findSpot(r, type, []) }])).toEqual({})
  })
})

const starter = (type: Item['type']) => STARTER.items.find((i) => i.type === type)!.id

describe('store', () => {
  beforeEach(() => useStore.setState({ design: STARTER, past: [], future: [], selected: null, dragging: false }))

  it('undoes and redoes add and remove', () => {
    s().add('sideTable')
    expect(s().design.items).toHaveLength(STARTER.items.length + 1)
    s().undo(); expect(s().design).toBe(STARTER); expect(s().selected).toBeNull()
    s().redo(); expect(s().design.items).toHaveLength(STARTER.items.length + 1)
  })
  it('treats a drag as one undo step', () => {
    s().startDrag(starter('coffeeTable'))
    for (let i = 0; i < 20; i++) s().dragTo(1.5 + i / 50, 1.5)
    s().endDrag()
    expect(s().past).toHaveLength(1)
    s().undo(); expect(s().design).toBe(STARTER)
  })
  it('adds no undo step for a plain click', () => {
    s().startDrag(starter('sofa')); s().endDrag()
    expect(s().past).toHaveLength(0)
  })
  it('does not move fixed items', () => {
    s().startDrag(starter('curtains')); s().dragTo(2, 2); s().endDrag(); s().rotate(starter('curtains'), 90)
    expect(s().design).toBe(STARTER)
  })
  it('clears redo after a new edit', () => {
    s().rotate(starter('sofa'), 90); s().undo(); s().rotate(starter('sofa'), 15)
    expect(s().future).toHaveLength(0)
  })
})

describe('changes', () => {
  const find = (type: Item['type']) => STARTER.items.find((i) => i.type === type)!
  it('finds nothing in the same design', () => expect(findChanges(STARTER, STARTER, 'Pune')).toEqual([]))
  it('describes every kind of change, and the costs add up', () => {
    const sofa = find('sofa'), shelf = find('bookshelf'), plant = find('plant')
    const after = {
      items: [
        ...STARTER.items.filter((i) => i !== plant).map((i): Item => (
          i === sofa ? { ...i, level: 'premium', color: '#c9a15a' } : i === shelf ? { ...i, type: 'shoeCabinet', level: 'basic' } : i)),
        { ...item('lamp', 1, 1), id: 'new', room: 'bedroom2' },
      ],
      finishes: { ...STARTER.finishes, living: { wall: '#c9cfbd', floor: 'walnut' as const } },
    }
    const changes = findChanges(STARTER, after, 'Pune')
    expect(changes.map((c) => [c.room, c.text, c.cost])).toEqual([
      ['Living room', '3-seat sofa: Comfort → Premium, new colour', 55000],
      ['Living room', 'Bookshelf, Comfort → Shoe cabinet, Basic', -9000],
      ['Living room', 'Remove: Potted plant, Comfort', -2000],
      ['Living room', 'New wall colour', 0],
      ['Living room', 'Floor: Walnut', 0],
      ['Second bedroom', 'Add: Floor lamp, Comfort', 5000],
    ])
    expect(changes.reduce((sum, c) => sum + c.cost, 0)).toBe(flatPrice(after.items, 'Pune') - flatPrice(STARTER.items, 'Pune'))
  })
})

describe('walking', () => {
  // Small steps in every direction from the main door, the way the walk view moves.
  const reach = (items: Item[]) => {
    const step = 0.1, [door] = entries(LIVING), rooms = new Set<string>(), seen = new Set<string>()
    const todo: [number, number][] = [[LIVING.x + (door.x0 + door.x1) / 2, LIVING.z + (door.z0 + door.z1) / 2]]
    while (todo.length) {
      const [x, z] = todo.pop()!, room = roomAt(x, z)
      if (room) rooms.add(room.id)
      for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const key = `${(x + dx).toFixed(1)}|${(z + dz).toFixed(1)}`
        if (seen.has(key) || !canStand(x + dx, z + dz, x, z, items)) continue
        seen.add(key); todo.push([x + dx, z + dz])
      }
    }
    return [...rooms].sort()
  }
  it('leads from the main door to every room', () => expect(reach(STARTER.items)).toEqual(ROOMS.map((r) => r.id).sort()))
  it('is stopped by furniture across a doorway', () => {
    expect(reach([{ ...item('bookshelf', 0.75, 0.15), room: 'kitchen' }])).toContain('dining')
    expect(reach([{ ...item('bookshelf', 0.75, 0.15), room: 'kitchen' }, { ...item('sofa', 1.05, 0.8), room: 'kitchen' }])).not.toContain('kitchen')
  })
})

describe('rooms', () => {
  beforeEach(() => useStore.setState({ design: STARTER, past: [], future: [], selected: null, dragging: false, room: 'bedroom1' }))

  it('adds furniture to the picked room, where it fits', () => {
    s().add('armchair')
    const added = s().design.items.at(-1)!
    expect(added.room).toBe('bedroom1')
    expect(findIssues(roomById('bedroom1'), [added])).toEqual({})
  })
  it('changes the finish of the picked room only', () => {
    s().finish({ floor: 'walnut' })
    expect(s().design.finishes.bedroom1.floor).toBe('walnut'); expect(s().design.finishes.living.floor).toBe('oak')
  })
  it('follows the selected item to its room', () => { s().select(starter('sofa')); expect(s().room).toBe('living') })
})
