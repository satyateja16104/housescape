// The flat as a new visitor sees it. The backend's tests read the same JSON.
import data from '../../../shared/starter-design.json'
import type { Design, Item } from '../store'
import { CATALOGUE, type ItemType, type Level } from './catalogue'
import { SAMPLE_ROOMS } from './flat'

type StarterItem = [room: string, type: ItemType, color: number, x: number, z: number, rot: number]

export const STARTER: Design = {
  finishes: data.finishes as Design['finishes'],
  items: (data.items as StarterItem[]).map(([room, type, color, x, z, rot], n): Item => ({
    id: `starter-${n}`, room, type, level: data.level as Level, color: CATALOGUE[type].colors[color], x, z, rot,
  })),
  rooms: SAMPLE_ROOMS,
}
