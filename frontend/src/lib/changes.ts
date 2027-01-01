import { CATALOGUE, FLOORS, LEVELS } from '../data/catalogue'
import { isFurnished } from '../data/flat'
import type { Design, Item } from '../store'
import { itemPrice } from './cost'

export interface Change { id: string; room: string; text: string; cost: number }

/** Also true for a copy, such as the one kept over a refresh. */
export const sameDesign = (a: Design, b: Design) => a === b || JSON.stringify(a) === JSON.stringify(b)

const levelName = (item: Item) => LEVELS.find((l) => l.id === item.level)!.name
const title = (item: Item) => `${CATALOGUE[item.type].name}, ${levelName(item)}`

/** What differs between two designs, in words, and what each change adds to the cost. */
export function findChanges(before: Design, after: Design, city: string): Change[] {
  const price = (item?: Item) => (item ? itemPrice(item, city) : 0)
  const old = new Map(before.items.map((i) => [i.id, i])), now = new Map(after.items.map((i) => [i.id, i]))
  const describe = (a?: Item, b?: Item) => {
    if (!a) return `Add: ${title(b!)}`
    if (!b) return `Remove: ${title(a)}`
    if (a.type !== b.type) return `${title(a)} → ${title(b)}`
    const parts = [a.level !== b.level && `${levelName(a)} → ${levelName(b)}`, a.color !== b.color && 'new colour'].filter(Boolean)
    return parts.length ? `${CATALOGUE[a.type].name}: ${parts.join(', ')}` : ''
  }
  return after.rooms.filter(isFurnished).flatMap((room) => {
    const ids = [...new Set([...old.keys(), ...now.keys()])].filter((id) => (old.get(id) ?? now.get(id))!.room === room.id)
    const items = ids.map((id) => ({ id, room: room.name, text: describe(old.get(id), now.get(id)), cost: price(now.get(id)) - price(old.get(id)) }))
    const a = before.finishes[room.id], b = after.finishes[room.id]
    return [
      ...items.filter((c) => c.text),
      ...(a.wall !== b.wall ? [{ id: `${room.id}-wall`, room: room.name, text: 'New wall colour', cost: 0 }] : []),
      ...(a.floor !== b.floor ? [{ id: `${room.id}-floor`, room: room.name, text: `Floor: ${FLOORS.find((f) => f.id === b.floor)!.name}`, cost: 0 }] : []),
    ]
  })
}
