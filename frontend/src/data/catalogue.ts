// Starter catalogue. PRICES ARE PLACEHOLDERS until real, dated prices are collected.
export type Level = 'basic' | 'comfort' | 'premium'
export const LEVELS: { id: Level; name: string }[] = [
  { id: 'basic', name: 'Basic' },
  { id: 'comfort', name: 'Comfort' },
  { id: 'premium', name: 'Premium' },
]

export type ItemType =
  | 'sofa' | 'armchair' | 'coffeeTable' | 'sideTable' | 'tvUnit'
  | 'bookshelf' | 'rug' | 'lamp' | 'plant' | 'curtains'

export interface CatalogueItem {
  name: string
  size: [w: number, d: number, h: number] // metres; the back of the item is at -z
  price: Record<Level, number> // INR
  madeToOrder?: boolean // the city factor applies
  flat?: boolean // other items may stand on it
  fixed?: { x: number; z: number; rot: number } // has one place in the room
  colors: string[]
}

const FABRIC = ['#8a9a8b', '#b9714f', '#c9a15a', '#6f7f8c', '#d8cbb8']
const WOOD = ['#a9744a', '#6f4a33', '#d0a878', '#e9e2d6']

export const CATALOGUE: Record<ItemType, CatalogueItem> = {
  sofa: { name: '3-seat sofa', size: [2.1, 0.85, 0.8], price: { basic: 30000, comfort: 55000, premium: 110000 }, colors: FABRIC },
  armchair: { name: 'Armchair', size: [0.8, 0.8, 0.8], price: { basic: 9000, comfort: 18000, premium: 38000 }, colors: FABRIC },
  coffeeTable: { name: 'Coffee table', size: [1.0, 0.55, 0.4], price: { basic: 5000, comfort: 12000, premium: 28000 }, colors: WOOD },
  sideTable: { name: 'Side table', size: [0.42, 0.42, 0.52], price: { basic: 2000, comfort: 4500, premium: 9000 }, colors: WOOD },
  tvUnit: { name: 'TV unit', size: [1.6, 0.4, 0.45], price: { basic: 30000, comfort: 50000, premium: 80000 }, madeToOrder: true, colors: WOOD },
  bookshelf: { name: 'Bookshelf', size: [0.8, 0.3, 1.8], price: { basic: 6000, comfort: 14000, premium: 30000 }, colors: WOOD },
  rug: { name: 'Rug', size: [2.0, 1.4, 0.02], price: { basic: 3000, comfort: 9000, premium: 25000 }, flat: true, colors: ['#e2d5c0', '#b9714f', '#8a9a8b', '#6f7f8c'] },
  lamp: { name: 'Floor lamp', size: [0.38, 0.38, 1.55], price: { basic: 2000, comfort: 5000, premium: 12000 }, colors: ['#f3e6cd', '#d9a25f', '#a9b5a6'] },
  plant: { name: 'Potted plant', size: [0.4, 0.4, 1.1], price: { basic: 800, comfort: 2000, premium: 4500 }, colors: ['#ece6da', '#b9714f', '#4d5356'] },
  curtains: { name: 'Curtains', size: [2.6, 0.16, 2.4], price: { basic: 5000, comfort: 12000, premium: 28000 }, flat: true, fixed: { x: 1.575, z: 0.08, rot: 0 }, colors: ['#e9dfcd', '#c98f6b', '#9aa894', '#8ea0ab'] },
}
export const ITEM_TYPES = Object.keys(CATALOGUE) as ItemType[]

export const WALL_COLORS = ['#f2ebdf', '#e6d3b8', '#c9cfbd', '#d9a98c', '#c5d0d4']
export type FloorId = 'oak' | 'walnut' | 'marble'
export const FLOORS: { id: FloorId; name: string; color: string }[] = [
  { id: 'oak', name: 'Oak', color: '#c79a6b' },
  { id: 'walnut', name: 'Walnut', color: '#7d5438' },
  { id: 'marble', name: 'Marble', color: '#e9e4da' },
]

// Livspace, "Calculate the 2BHK Interior Design Cost for 2026": painting from Rs 18 per sq ft.
export const PAINT_PER_SQFT = 18
