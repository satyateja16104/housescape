import { CATALOGUE, PAINT_PER_SQFT } from '../data/catalogue'
import { WALL_AREA } from '../data/room'
import type { Item } from '../store'

// Hyderabad and Chennai are the base. A 2026 Magicbricks guide puts Mumbai and
// Delhi 15-30% higher; 1.2 is our pick from the lower half of that range.
const CITY_FACTOR: Record<string, number> = {
  hyderabad: 1, chennai: 1, mumbai: 1.2, delhi: 1.2, 'new delhi': 1.2,
}
export const KNOWN_CITIES = ['Hyderabad', 'Chennai', 'Mumbai', 'Delhi']

export function cityFactor(city: string) {
  const factor = CITY_FACTOR[city.trim().toLowerCase()]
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
