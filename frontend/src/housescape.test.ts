import cases from '../../shared/layout-cases.json'
import second from '../../shared/second-flat.json'
import { beforeEach, describe, expect, it } from 'vitest'
import { CATALOGUE, ITEM_TYPES, PRICE_PARTS } from './data/catalogue'
import { entries, isFurnished, SAMPLE_ROOMS as ROOMS, suits, windowSpot, type RoomPlan } from './data/flat'
import { cityFactor, inr, flatPrice, itemPrice, paintPrice, roomPrice } from './lib/cost'
import { findChanges } from './lib/changes'
import { totalCost, workCost, worksFor } from './lib/estimate'
import { groupByHome } from './lib/homes'
import type { Project } from './lib/projects'
import * as plan from './lib/planEdits'
import { canStand, roomAt } from './lib/walking'
import * as layout from './lib/layout'
import { STARTER } from './data/starterDesign'
import { currentRoom, emptyDesign, itemsIn, useStore, type Item } from './store'

const roomById = (id: string) => ROOMS.find((r) => r.id === id)!
const LIVING = roomById('living'), FURNISHED = ROOMS.filter(isFurnished)
const SECOND = second.rooms as RoomPlan[]
const { corners, placeInRoom } = layout
const findIssues = (room: RoomPlan, items: Item[], rooms = ROOMS) => layout.findIssues(room, items, rooms)
const findWalkwayIssues = (room: RoomPlan, items: Item[], rooms = ROOMS) => layout.findWalkwayIssues(room, items, rooms)
const findSpot = (room: RoomPlan, type: Item['type'], items: Item[], rooms = ROOMS) => layout.findSpot(room, type, items, rooms)

const item = (type: Item['type'], x: number, z: number, rot = 0, id: string = type): Item =>
  ({ id, room: 'living', type, level: 'comfort', color: '#fff', x, z, rot })
const s = () => useStore.getState()
/** The prices change when they are read from the shops again. */
const price = (type: Item['type'], level: Item['level'] = 'comfort') => CATALOGUE[type].price[level]

describe('cost', () => {
  it('applies the city factor only to made-to-order work', () => {
    expect(itemPrice({ type: 'wardrobe', level: 'comfort' }, 'Mumbai')).toBe(Math.round(price('wardrobe') * 1.2))
    expect(itemPrice({ type: 'sofa', level: 'comfort' }, 'Mumbai')).toBe(price('sofa'))
    expect(paintPrice(LIVING, 'Mumbai')).toBeGreaterThan(paintPrice(LIVING, 'Hyderabad'))
  })
  it('adds up the parts of a price, such as a bed and its mattress', () => {
    const parts = PRICE_PARTS.doubleBed.premium
    expect(parts.length).toBeGreaterThan(1)
    expect(price('doubleBed', 'premium')).toBe(parts.reduce((sum, p) => sum + p.price, 0))
  })
  it('uses the average for cities it does not know', () => {
    expect(cityFactor('  delhi ')).toEqual({ factor: 1.2, known: true })
    expect(cityFactor('Jaipur')).toEqual({ factor: 1, known: false })
  })
  it('totals items and paint', () => {
    expect(roomPrice(LIVING, [], 'Pune')).toBe(paintPrice(LIVING, 'Pune'))
    expect(roomPrice(LIVING, [item('sofa', 0, 0), item('rug', 0, 0)], 'Pune')).toBe(price('sofa') + price('rug') + paintPrice(LIVING, 'Pune'))
  })
  it('adds up the furnished rooms, and leaves out the bathrooms', () => {
    const paint = FURNISHED.reduce((sum, r) => sum + paintPrice(r, 'Pune'), 0)
    expect(FURNISHED).toHaveLength(5)
    expect(flatPrice({ rooms: ROOMS, items: [] }, 'Pune')).toBe(paint)
    expect(flatPrice({ rooms: ROOMS, items: [item('sofa', 0, 0), { ...item('rug', 0, 0), room: 'bedroom1' }] }, 'Pune')).toBe(price('sofa') + price('rug') + paint)
  })
  it('formats in Indian style', () => expect(inr(1234567)).toBe('₹12,34,567'))
})

describe('estimate', () => {
  const works = worksFor(STARTER), find = (id: string) => works.find((w) => w.id === id)!
  it('measures the work from the rooms and the fitted furniture', () => {
    expect(find('ceiling').quantity).toBe(640) // 59.46 m2
    expect(find('electrical').quantity).toBe(730) // with the bathrooms
    expect(find('wardrobes').quantity).toBe(Math.round(STARTER.items.filter((i) => i.type === 'wardrobe').length * 1.8 * 2.2 * 10.7639))
    expect(find('tvWall').quantity).toBe(1)
  })
  it('measures both sizes of wardrobe', () => {
    const small = worksFor({ rooms: ROOMS, items: [{ ...item('smallWardrobe', 1, 1), room: 'bedroom1' }] })
    expect(small.find((w) => w.id === 'wardrobes')!.quantity).toBe(Math.round(1.2 * 2.2 * 10.7639))
  })
  it('leaves out loose furniture, and work that the design has no use for', () => {
    const without = worksFor({ rooms: ROOMS, items: STARTER.items.filter((i) => i.type !== 'wardrobe' && i.type !== 'tvUnit') })
    expect(without.map((w) => w.id)).toEqual(['ceiling', 'paint', 'kitchen', 'electrical', 'flooring'])
    expect(worksFor({ rooms: ROOMS, items: [...STARTER.items, item('sofa', 1, 1)] })).toEqual(works)
  })
  it('applies the market rates and the city factor', () => {
    expect(workCost(find('ceiling'), 'comfort', 'Hyderabad')).toEqual([90000, 134000])
    expect(workCost(find('ceiling'), 'comfort', 'Mumbai')).toEqual([108000, 161000])
  })
  it('costs more at a higher level, and adds up', () => {
    const [basic, comfort, premium] = (['basic', 'comfort', 'premium'] as const).map((level) => totalCost(works, level, 'Pune'))
    for (const n of [0, 1]) { expect(comfort[n]).toBeGreaterThan(basic[n]); expect(premium[n]).toBeGreaterThan(comfort[n]) }
    expect(totalCost([], 'basic', 'Pune')).toEqual([0, 0])
    expect(comfort[0]).toBe(works.reduce((sum, w) => sum + workCost(w, 'comfort', 'Pune')[0], 0))
  })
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
      rooms: ROOMS,
    }
    const changes = findChanges(STARTER, after, 'Pune')
    expect(changes.map((c) => [c.room, c.text, c.cost])).toEqual([
      ['Living room', '3-seat sofa: Comfort → Premium, new colour', price('sofa', 'premium') - price('sofa')],
      ['Living room', 'Bookshelf, Comfort → Shoe cabinet, Basic', price('shoeCabinet', 'basic') - price('bookshelf')],
      ['Living room', 'Remove: Potted plant, Comfort', -price('plant')],
      ['Living room', 'New wall colour', 0],
      ['Living room', 'Floor: Walnut', 0],
      ['Second bedroom', 'Add: Floor lamp, Comfort', price('lamp')],
    ])
    expect(changes.reduce((sum, c) => sum + c.cost, 0)).toBe(flatPrice(after, 'Pune') - flatPrice(STARTER, 'Pune'))
  })
})

describe('walking', () => {
  // Small steps in every direction from the main door, the way the walk view moves.
  const reach = (items: Item[], plan = ROOMS) => {
    const first = plan.find((r) => r.openings.some((o) => o.type === 'door' && !o.leadsTo))!
    const step = 0.1, [door] = entries(first, plan), rooms = new Set<string>(), seen = new Set<string>()
    const todo: [number, number][] = [[first.x + (door.x0 + door.x1) / 2, first.z + (door.z0 + door.z1) / 2]]
    while (todo.length) {
      const [x, z] = todo.pop()!, room = roomAt(plan, x, z)
      if (room) rooms.add(room.id)
      for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const key = `${(x + dx).toFixed(1)}|${(z + dz).toFixed(1)}`
        if (seen.has(key) || !canStand(x + dx, z + dz, x, z, { items, rooms: plan })) continue
        seen.add(key); todo.push([x + dx, z + dz])
      }
    }
    return [...rooms].sort()
  }
  it('leads from the main door to every room', () => expect(reach(STARTER.items)).toEqual(ROOMS.map((r) => r.id).sort()))
  it('leads to every room of another flat', () => expect(reach([], SECOND)).toEqual(SECOND.map((r) => r.id).sort()))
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

describe('another flat', () => {
  const room = (id: string) => SECOND.find((r) => r.id === id)!
  beforeEach(() => useStore.setState({ design: emptyDesign(SECOND), past: [], future: [], selected: null, dragging: false, room: 'living' }))

  it('furnishes some kinds of rooms only, and a living and dining room with the items of both', () => {
    expect(SECOND.filter(isFurnished).map((r) => r.id)).toEqual(['livingDining', 'kitchen', 'bedroom1', 'bedroom2'])
    expect(Object.keys(s().design.finishes)).toEqual(['livingDining', 'kitchen', 'bedroom1', 'bedroom2'])
    expect([CATALOGUE.sofa, CATALOGUE.diningSet, CATALOGUE.doubleBed].map((c) => suits(room('livingDining'), c.rooms))).toEqual([true, true, false])
    expect(suits(room('passage'), CATALOGUE.lamp.rooms)).toBe(false)
  })
  it('picks a room of this flat when the last one was of another', () => expect(currentRoom(s()).id).toBe('livingDining'))
  it('adds furniture that fits', () => {
    for (const type of ['sofa', 'diningSet'] as const) s().add(type)
    expect(s().design.items.map((i) => i.room)).toEqual(['livingDining', 'livingDining'])
    expect(findIssues(room('livingDining'), s().design.items, SECOND)).toEqual({})
  })
  it('starts over without furniture, not with the sample flat', () => {
    s().add('sofa'); s().reset()
    expect(s().design).toEqual(emptyDesign(SECOND))
  })
  it('goes back to the other flat with undo', () => {
    s().edit(() => STARTER); expect(currentRoom(s()).id).toBe('living')
    s().undo(); expect(s().design.rooms).toBe(SECOND)
  })
  it('keeps the plan when a copy of it comes back from the server', () => {
    const copy = JSON.parse(JSON.stringify(SECOND)).map(({ id, ...rest }: RoomPlan) => ({ ...rest, id }))
    s().edit((d) => ({ ...d, items: [{ ...item('sofa', 1, 1), room: 'livingDining' }], rooms: copy }))
    expect(s().design.rooms).toBe(SECOND); expect(s().design.items).toHaveLength(1)
  })
  it('does not take a home of the same size for the same home', () => {
    const other = structuredClone(SECOND), door = other.find((r) => r.id === 'bathroom1')!.openings[0]
    door.from += 0.3; door.to += 0.3
    s().edit(() => emptyDesign(other)); expect(s().design.rooms).toBe(other)
    const renamed = structuredClone(other); renamed[0].name = 'Hall'
    s().edit(() => emptyDesign(renamed)); expect(s().design.rooms[0].name).toBe('Hall')
  })
  it('has a room to work on before one is picked', () => {
    useStore.setState({ room: '' })
    expect(currentRoom(s()).id).toBe('livingDining')
  })
  it('costs what its own rooms need', () => {
    const paint = SECOND.filter(isFurnished).reduce((sum, r) => sum + paintPrice(r, 'Pune'), 0)
    expect(flatPrice(s().design, 'Pune')).toBe(paint)
    const works = worksFor(s().design), sqft = (ids: string[]) => Math.round(ids.reduce((sum, id) => sum + room(id).w * room(id).d, 0) * 10.7639)
    expect(works.find((w) => w.id === 'ceiling')!.quantity).toBe(sqft(['livingDining', 'passage', 'kitchen', 'other1', 'bedroom1', 'bedroom2']))
    expect(works.find((w) => w.id === 'electrical')!.quantity).toBe(sqft(SECOND.map((r) => r.id)))
  })
})

describe('saved homes', () => {
  const home = (id: string) => ({ id, name: id, rooms: SECOND })
  const project = (id: string, home_id: string | null) => ({ id, home_id }) as Project
  const ids = (homes: string[], projects: Project[]) => groupByHome(homes.map(home), projects).map((g) => [g.home?.id ?? null, g.projects.map((p) => p.id)])

  it('puts every design under its home, and the sample flat last', () =>
    expect(ids(['a', 'b'], [project('1', null), project('2', 'a'), project('3', 'a')])).toEqual([['a', ['2', '3']], ['b', []], [null, ['1']]]))
  it('leaves the sample flat out when it has no designs', () => {
    expect(ids(['a'], [])).toEqual([['a', []]])
    expect(ids([], [])).toEqual([])
  })
})

describe('correcting a plan', () => {
  const draft = plan.toDraft(SECOND)
  const built = (d: plan.Draft) => Object.fromEntries(plan.fromDraft(d).map((r) => [r.id, r]))
  /** Every door and gap is in both rooms, at the same place on the wall that they share. */
  const fitsTogether = (rooms: RoomPlan[]) => rooms.every((r) => r.openings.every((o) => {
    const other = rooms.find((p) => p.id === o.leadsTo), along = o.side === 'N' || o.side === 'S' ? 'x' : 'z'
    return o.from >= 0 && o.to <= (along === 'x' ? r.w : r.d) + 1e-6
      && (!o.leadsTo || other!.openings.some((p) => p.leadsTo === r.id && Math.abs(p.from + other![along] - o.from - r[along]) < 0.011))
  }))

  it('changes nothing by itself', () => {
    const rooms = plan.fromDraft(draft)
    expect(rooms.map(({ x, z, w, d }) => [x, z, w, d])).toEqual(SECOND.map(({ x, z, w, d }) => [x, z, w, d]))
    for (const [n, r] of rooms.entries()) {
      const key = (o: RoomPlan['openings'][number]) => `${o.side} ${o.from} ${o.to} ${o.type}`
      expect(r.openings.map(key).sort()).toEqual(SECOND[n].openings.map(key).sort())
    }
  })
  it('moves a wall for all rooms along it, and keeps the doors where they are', () => {
    const now = built(plan.moveWall(draft, 'bedroom1', 'S', 0.3))
    expect([now.bedroom1.d, now.livingDining1.d, now.passage1.d, now.kitchen1.d]).toEqual([3.9, 3.9, 0.8, 2.7])
    expect(now.balcony1.d).toBe(3.6) // on the same line, but it does not touch
    expect(fitsTogether(Object.values(now))).toBe(true)
    const narrower = built(plan.moveWall(draft, 'livingDining', 'W', 0.5))
    expect(narrower.livingDining1.openings.find((o) => o.side === 'N')!.from).toBe(1)
  })
  it('lets a dragged wall snap to the next room', () => {
    const apart = plan.moveWall(plan.removeRoom(draft, 'passage'), 'bedroom2', 'N', 0.9) // now 2.24 m below the main bedroom
    const by = plan.snapWall(apart, 'bedroom1', 'S', 2.05)
    expect(by).toBeCloseTo(2.12)
    expect(plan.neighbours(plan.moveWall(apart, 'bedroom1', 'S', by), 'bedroom1').map((n) => n.room.key)).toContain('bedroom2')
    expect(plan.snapWall(apart, 'bedroom1', 'S', 1)).toBe(1) // nothing is close
    for (const little of [0.05, 0.1, -0.15]) expect(plan.snapWall(draft, 'bedroom1', 'S', little)).toBe(little) // not back to where it was
  })
  it('does not make a room smaller than allowed', () =>
    expect(built(plan.moveWall(draft, 'bedroom1', 'S', 5)).passage1.d).toBe(0.6))
  it('sets the scale from one known size', () => {
    const now = plan.fromDraft(plan.setScale(draft, 'bedroom1', 'w', 4.5)!)
    expect(now.find((r) => r.id === 'bedroom1')).toMatchObject({ w: 4.5, d: 4.5 })
    expect(fitsTogether(now)).toBe(true)
    expect(now.flatMap((r) => r.openings)).toHaveLength(SECOND.flatMap((r) => r.openings).length)
    expect(plan.setScale(draft, 'bedroom1', 'w', 15)).toBe(null) // the others would be too large
  })
  it('removes a room with its doors, and adds one with a door', () => {
    const without = plan.removeRoom(draft, 'kitchen')
    expect(built(without).passage1.openings.some((o) => o.leadsTo?.startsWith('kitchen'))).toBe(false)
    const { draft: added, key } = plan.addRoom(draft, 'bedroom2', 'E')
    expect(plan.neighbours(added, key).map((n) => n.room.key)).toEqual(['bedroom2'])
    const now = plan.fromDraft(plan.addOpening(added, { type: 'door', room: key, side: 'W', leadsTo: 'bedroom2' }).draft)
    expect(now.at(-1)).toMatchObject({ id: 'other2', w: 1.2, d: 2.96, openings: [{ leadsTo: 'bedroom2', type: 'door' }] })
    expect(fitsTogether(now)).toBe(true)
  })
  it('turns a gap into a door on both sides, and back', () => {
    const gap = draft.openings.find((o) => o.type === 'gap')!, doors = plan.fromDraft(plan.swapDoorAndGap(draft, gap.key))
    expect(doors.flatMap((r) => r.openings).filter((o) => o.type === 'gap')).toEqual([])
    expect(fitsTogether(doors)).toBe(true)
    expect(plan.swapDoorAndGap(plan.swapDoorAndGap(draft, gap.key), gap.key)).toEqual(draft)
  })
  it('has one main door', () => {
    const { draft: moved } = plan.addOpening(draft, { type: 'door', room: 'kitchen', side: 'W' })
    expect(plan.fromDraft(moved).filter((r) => r.openings.some((o) => o.type === 'door' && !o.leadsTo)).map((r) => r.id)).toEqual(['kitchen1'])
  })
  it('puts a new opening where the wall is free', () => {
    const now = built(plan.addOpening(draft, { type: 'door', room: 'passage', side: 'N', leadsTo: 'livingDining' }).draft)
    const [gap, door] = ['gap', 'door'].map((type) => now.passage1.openings.find((o) => o.leadsTo === 'livingDining1' && o.type === type)!)
    expect(door.to <= gap.from || door.from >= gap.to).toBe(true)
  })
  it('gives a room a new id with its kind', () =>
    expect(built(plan.changeRoom(draft, 'other1', { kind: 'bathroom' })).bathroom1.name).toBe('Utility'))
  it('keeps an opening on its wall', () => {
    const at = draft.openings.findIndex((o) => o.type === 'window')
    const now = plan.fromDraft(plan.changeOpening(draft, draft.openings[at].key, { from: 20, to: 21.5 }))
    expect(fitsTogether(now)).toBe(true)
  })
})
