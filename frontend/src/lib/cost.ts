import { CATALOGUE, CITY_FACTORS, PAINT_PER_SQFT } from '../data/catalogue'
import { isFurnished, wallArea, type RoomPlan } from '../data/flat'
import type { Design, Item } from '../store'

const CITY_FACTOR = Object.fromEntries(Object.entries(CITY_FACTORS).map(([city, f]) => [city.toLowerCase(), f]))
export const SQFT_PER_M2 = 10.7639
export const KNOWN_CITIES = Object.keys(CITY_FACTORS)

export function cityFactor(city: string) {
  const factor: number | undefined = CITY_FACTOR[city.trim().toLowerCase()]
  return { factor: factor ?? 1, known: factor !== undefined }
}

export function itemPrice(item: Pick<Item, 'type' | 'level'>, city: string) {
  const c = CATALOGUE[item.type]
  return Math.round(c.price[item.level] * (c.madeToOrder ? cityFactor(city).factor : 1))
}

export const paintPrice = (room: RoomPlan, city: string) =>
  Math.round((wallArea(room) * SQFT_PER_M2 * PAINT_PER_SQFT * cityFactor(city).factor) / 100) * 100

/** What one room costs, given the items in that room. */
export const roomPrice = (room: RoomPlan, items: Pick<Item, 'type' | 'level'>[], city: string) =>
  items.reduce((sum, i) => sum + itemPrice(i, city), paintPrice(room, city))

export const flatPrice = ({ items, rooms }: Pick<Design, 'items' | 'rooms'>, city: string) =>
  rooms.filter(isFurnished).reduce((sum, r) => sum + roomPrice(r, items.filter((i) => i.room === r.id), city), 0)

export const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')
