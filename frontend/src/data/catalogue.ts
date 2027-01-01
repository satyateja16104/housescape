// The data is in the folder shared because the backend reads it too.
import data from '../../../shared/catalogue.json'
import prices from '../../../shared/furniture-prices.json'

export type Level = 'basic' | 'comfort' | 'premium'
export type ItemType = keyof typeof data.items
export type FloorId = 'oak' | 'walnut' | 'marble'

export interface CatalogueItem {
  name: string
  rooms: string[] // where it makes sense
  size: [w: number, d: number, h: number] // metres; the back of the item is at -z
  price: Record<Level, number> // INR
  madeToOrder?: boolean // the city factor applies
  flat?: boolean // other items may stand on it
  reach?: boolean // people must be able to walk up to it
  atWindow?: boolean // hangs at the room's window and cannot be moved
  colors: string[]
}

export const LEVELS = data.levels as { id: Level; name: string }[]

/** A product or piece of work that a price consists of, and the page where it was read. */
export interface PricePart { name: string; price: number; url: string }
export const PRICE_PARTS: Record<ItemType, Record<Level, PricePart[]>> = prices.items
export const PRICES_CHECKED = prices.checked
const sum = (parts: PricePart[]) => parts.reduce((total, p) => total + p.price, 0)
const priceOf = ({ basic, comfort, premium }: Record<Level, PricePart[]>) => ({ basic: sum(basic), comfort: sum(comfort), premium: sum(premium) })

export const CATALOGUE = Object.fromEntries(
  Object.entries(data.items).map(([type, item]) => [type, { ...item, price: priceOf(PRICE_PARTS[type as ItemType]) }]),
) as unknown as Record<ItemType, CatalogueItem>
export const ITEM_TYPES = Object.keys(CATALOGUE) as ItemType[]
export const WALL_COLORS = data.wallColors
export const FLOORS = data.floors as { id: FloorId; name: string; color: string }[]
export const PAINT_PER_SQFT = data.paintPerSqft
export const CITY_FACTORS: Record<string, number> = data.cityFactors
