import { CATALOGUE, CITY_FACTORS, PAINT_PER_SQFT } from '../data/catalogue'
import { WALL_AREA } from '../data/room'
import type { Item } from '../store'

const CITY_FACTOR = Object.fromEntries(Object.entries(CITY_FACTORS).map(([city, f]) => [city.toLowerCase(), f]))
export const KNOWN_CITIES = Object.keys(CITY_FACTORS)

export function cityFactor(city: string) {
  const factor: number | undefined = CITY_FACTOR[city.trim().toLowerCase()]
  return { factor: factor ?? 1, known: factor !== undefined }
}

export function itemPrice(item: Pick<Item, 'type' | 'level'>, city: string) {
  const c = CATALOGUE[item.type]
  return Math.round(c.price[item.level] * (c.madeToOrder ? cityFactor(city).factor : 1))
}

export const paintPrice = (city: string) =>
  Math.round((WALL_AREA * 10.7639 * PAINT_PER_SQFT * cityFactor(city).factor) / 100) * 100

export const totalPrice = (items: Pick<Item, 'type' | 'level'>[], city: string) =>
  items.reduce((sum, i) => sum + itemPrice(i, city), paintPrice(city))

export const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')
