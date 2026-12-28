// The data is in shared/catalogue.json because the backend reads it too.
import data from '../../../shared/catalogue.json'

export type Level = 'basic' | 'comfort' | 'premium'
export type ItemType = keyof typeof data.items
export type FloorId = 'oak' | 'walnut' | 'marble'

export interface CatalogueItem {
  name: string
  size: [w: number, d: number, h: number] // metres; the back of the item is at -z
  price: Record<Level, number> // INR
  madeToOrder?: boolean // the city factor applies
  flat?: boolean // other items may stand on it
  reach?: boolean // people must be able to walk up to it
  fixed?: { x: number; z: number; rot: number } // has one place in the room
  colors: string[]
}

export const LEVELS = data.levels as { id: Level; name: string }[]
export const CATALOGUE = data.items as unknown as Record<ItemType, CatalogueItem>
export const ITEM_TYPES = Object.keys(CATALOGUE) as ItemType[]
export const WALL_COLORS = data.wallColors
export const FLOORS = data.floors as { id: FloorId; name: string; color: string }[]
export const PAINT_PER_SQFT = data.paintPerSqft
export const CITY_FACTORS: Record<string, number> = data.cityFactors
