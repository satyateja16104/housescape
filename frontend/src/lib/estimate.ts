import { CATALOGUE, type ItemType, type Level } from '../data/catalogue'
import { wallArea, type RoomPlan } from '../data/flat'
import data from '../data/interiorRates.json'
import type { Design } from '../store'
import { cityFactor, SQFT_PER_M2 } from './cost'

export type Range = [low: number, high: number]
export type WorkId = 'ceiling' | 'paint' | 'kitchen' | 'wardrobes' | 'tvWall' | 'electrical' | 'flooring'
export interface Work {
  id: WorkId; name: string; unit: string; covers: string
  optional?: boolean // not every home needs it, so it starts unticked
  levels: Record<Level, { what: string; rate: Range }>
  source: { name: string; url: string }
}

const WORKS = data.works as unknown as Work[]
export const RATES_CHECKED = data.checked

const floorArea = (rooms: RoomPlan[]) => rooms.reduce((sum, r) => sum + r.w * r.d, 0)

type Measured = Pick<Design, 'items' | 'rooms'>

/** How much of each kind of work a design needs, in the unit of its rate. Loose furniture is not interior work. */
function quantities({ items, rooms }: Measured): Record<WorkId, number> {
  const dry = rooms.filter((r) => r.kind !== 'bathroom' && r.kind !== 'balcony') // the others have tiles and no false ceiling
  const all = (type: ItemType) => items.filter((i) => i.type === type).length
  const front = (type: ItemType) => all(type) * CATALOGUE[type].size[0] * CATALOGUE[type].size[2], floor = floorArea(dry)
  const inSqft = {
    ceiling: floor,
    paint: floor + dry.reduce((sum, r) => sum + wallArea(r), 0),
    kitchen: floorArea(rooms.filter((r) => r.kind === 'kitchen')),
    wardrobes: front('wardrobe') + front('smallWardrobe'),
    electrical: floorArea(rooms),
    flooring: floor,
  }
  const rounded = Object.fromEntries(Object.entries(inSqft).map(([id, area]) => [id, Math.round(area * SQFT_PER_M2)]))
  return { ...rounded, tvWall: all('tvUnit') } as Record<WorkId, number>
}

/** The work that a design needs. Work it has no use for is left out. */
export function worksFor(design: Measured): (Work & { quantity: number })[] {
  const needed = quantities(design)
  return WORKS.map((w) => ({ ...w, quantity: needed[w.id] })).filter((w) => w.quantity > 0)
}

/** To the nearest thousand: the rates are not more exact than that. */
export const workCost = (work: Work & { quantity: number }, level: Level, city: string) =>
  work.levels[level].rate.map((rate) => Math.round((work.quantity * rate * cityFactor(city).factor) / 1000) * 1000) as Range

export const totalCost = (works: (Work & { quantity: number })[], level: Level, city: string) =>
  works.map((w) => workCost(w, level, city)).reduce<Range>(([low, high], [a, b]) => [low + a, high + b], [0, 0])
