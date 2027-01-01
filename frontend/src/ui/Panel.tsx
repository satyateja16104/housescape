import { useMemo } from 'react'
import { CATALOGUE, FLOORS, ITEM_TYPES, LEVELS, WALL_COLORS } from '../data/catalogue'
import { FURNISHED, roomById, WALKWAY, windowSpot, type RoomPlan } from '../data/flat'
import { cityFactor, flatPrice, inr, itemPrice, KNOWN_CITIES, paintPrice, roomPrice } from '../lib/cost'
import { findIssues, findWalkwayIssues } from '../lib/layout'
import { useRoomItems, useStore, type Item } from '../store'
import { Brief } from './Brief'
import { Chat } from './Chat'
import { Projects } from './Projects'

const MM = Math.round(WALKWAY * 1000)

function Swatches({ colors, value, onPick, label }: { colors: string[]; value: string; onPick: (c: string) => void; label: string }) {
  return (
    <div className="swatches" role="group" aria-label={label}>
      {colors.map((c, i) => (
        <button key={c} style={{ background: c }} aria-pressed={c === value} aria-label={`${label} ${i + 1}`} onClick={() => onPick(c)} />
      ))}
    </div>
  )
}

function Cost() {
  const items = useStore((s) => s.design.items), budget = useStore((s) => s.budget), city = useStore((s) => s.city)
  const { set } = useStore.getState()
  const total = flatPrice(items, city), left = budget - total, { factor, known } = cityFactor(city)
  return (
    <section className={left < 0 ? 'cost over' : 'cost'}>
      <p className="total" aria-live="polite">{inr(total)}</p>
      <div className="bar"><i style={{ width: `${Math.min(100, budget ? (total / budget) * 100 : 100)}%` }} /></div>
      <p className="left">{left < 0 ? `${inr(-left)} over budget` : `${inr(left)} left`}</p>
      <div className="fields">
        <label>Budget (₹)
          <input id="budget" type="number" min={0} step={10000} value={budget || ''} onChange={(e) => set({ budget: Math.max(0, Number(e.target.value)) })} />
        </label>
        <label>City
          <input id="city" list="cities" value={city} onChange={(e) => set({ city: e.target.value })} />
          <datalist id="cities">{KNOWN_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
      </div>
      <p className="note">
        {known ? (factor > 1 ? `Made-to-order work costs about ${Math.round((factor - 1) * 100)}% more here. ` : '') : 'Average prices used for your city. '}
        Furniture prices are placeholders, not real quotes.
      </p>
    </section>
  )
}

/** Broken rules in one room: per item id, and for the room as a whole. */
function useRoomIssues(room: RoomPlan, items: Item[]) {
  return useMemo(() => {
    const byItem = findIssues(room, items), { unreachable, blocked } = findWalkwayIssues(room, items)
    for (const id of unreachable) (byItem[id] ??= []).push(`No ${MM} mm walkway to its front`)
    return { byItem, ofRoom: blocked.map((name) => `The way to the ${name} is narrower than ${MM} mm`) }
  }, [room, items])
}

export function RoomButton({ room }: { room: RoomPlan }) {
  const items = useRoomItems(room.id), city = useStore((s) => s.city), picked = useStore((s) => s.room === room.id)
  const { byItem, ofRoom } = useRoomIssues(room, items)
  const problem = ofRoom.length > 0 || Object.keys(byItem).length > 0
  return (
    <button className="row" aria-pressed={picked} onClick={() => useStore.getState().pickRoom(room.id)}>
      <span>{room.name}<small className={problem ? 'bad' : ''}>{problem ? 'Needs a fix' : items.length ? `${items.length} items` : 'Empty'}</small></span>
      <b>{inr(roomPrice(room, items, city))}</b>
    </button>
  )
}

function Editor({ item }: { item: Item }) {
  const { update, rotate, remove } = useStore.getState()
  const c = CATALOGUE[item.type]
  return (
    <div className="editor">
      <div className="segments" role="group" aria-label="Price level">
        {LEVELS.map((l) => (
          <button key={l.id} aria-pressed={item.level === l.id} onClick={() => update(item.id, { level: l.id })}>{l.name}</button>
        ))}
      </div>
      <Swatches label="Colour" colors={c.colors} value={item.color} onPick={(color) => update(item.id, { color })} />
      <div className="actions">
        {!c.atWindow && <><button onClick={() => rotate(item.id, -90)}>Turn left</button><button onClick={() => rotate(item.id, 90)}>Turn right</button></>}
        <button className="danger" onClick={() => remove(item.id)}>Remove</button>
      </div>
    </div>
  )
}

function RoomEditor({ room }: { room: RoomPlan }) {
  const items = useRoomItems(room.id), { wall, floor } = useStore((s) => s.design.finishes[room.id])
  const selected = useStore((s) => s.selected), city = useStore((s) => s.city)
  const { select, add, finish } = useStore.getState()
  const { byItem, ofRoom } = useRoomIssues(room, items)
  const canAdd = ITEM_TYPES.filter((t) => CATALOGUE[t].rooms.includes(room.kind)
    && (!CATALOGUE[t].atWindow || (windowSpot(room, CATALOGUE[t].size) && !items.some((i) => i.type === t))))
  return (
    <>
      <section>
        <h2>{room.name}</h2>
        {ofRoom.map((text) => <p key={text} className="issue">{text}</p>)}
        <ul className="items">
          {items.map((i) => (
            <li key={i.id} className={selected === i.id ? 'open' : ''}>
              <button className="row" aria-expanded={selected === i.id} onClick={() => select(selected === i.id ? null : i.id)}>
                <span>{CATALOGUE[i.type].name}<small>{LEVELS.find((l) => l.id === i.level)!.name}</small></span>
                <b>{inr(itemPrice(i, city))}</b>
              </button>
              {byItem[i.id] && <p className="issue">{[...new Set(byItem[i.id])].join('. ')}</p>}
              {selected === i.id && <Editor item={i} />}
            </li>
          ))}
          <li><div className="row"><span>Wall paint<small>Walls only, with labour</small></span><b>{inr(paintPrice(room, city))}</b></div></li>
        </ul>
      </section>
      <section>
        <h2>Add furniture</h2>
        <div className="add">{canAdd.map((t) => <button key={t} onClick={() => add(t)}>{CATALOGUE[t].name}</button>)}</div>
      </section>
      <section>
        <h2>Walls</h2>
        <Swatches label="Wall colour" colors={WALL_COLORS} value={wall} onPick={(c) => finish({ wall: c })} />
        <h2>Floor</h2>
        <div className="segments" role="group" aria-label="Floor">
          {FLOORS.map((f) => <button key={f.id} aria-pressed={floor === f.id} onClick={() => finish({ floor: f.id })}>{f.name}</button>)}
        </div>
        <p className="note">Flooring and the television are shown but not in the budget.</p>
      </section>
    </>
  )
}

export function Panel() {
  const room = useStore((s) => roomById(s.room))
  return (
    <aside>
      <Cost />
      <Brief />
      <Chat />
      <Projects />
      <section>
        <h2>Rooms</h2>
        <div className="rooms">{FURNISHED.map((r) => <RoomButton key={r.id} room={r} />)}</div>
        <p className="note">Bathrooms are shown but not furnished or priced.</p>
      </section>
      <RoomEditor room={room} />
    </aside>
  )
}
