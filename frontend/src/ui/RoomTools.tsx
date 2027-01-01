import { useMemo } from 'react'
import { CATALOGUE, FLOORS, ITEM_TYPES, LEVELS, PRICE_PARTS, WALL_COLORS } from '../data/catalogue'
import { isFurnished, suits, WALKWAY, windowSpot, type RoomPlan } from '../data/flat'
import { inr, itemPrice, roomPrice } from '../lib/cost'
import { findIssues, findWalkwayIssues } from '../lib/layout'
import { currentRoom, useRoomItems, useStore, type Item } from '../store'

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

/** Broken rules in one room: per item id, and for the room as a whole. */
function useRoomIssues(room: RoomPlan, items: Item[]) {
  const rooms = useStore((s) => s.design.rooms)
  return useMemo(() => {
    const byItem = findIssues(room, items, rooms), { unreachable, blocked } = findWalkwayIssues(room, items, rooms)
    for (const id of unreachable) (byItem[id] ??= []).push(`No ${MM} mm walkway to its front`)
    return { byItem, ofRoom: blocked.map((name) => `The way to the ${name} is narrower than ${MM} mm`) }
  }, [room, items, rooms])
}

export function RoomButton({ room, showPrice }: { room: RoomPlan; showPrice?: boolean }) {
  const items = useRoomItems(room.id), city = useStore((s) => s.city), picked = useStore((s) => currentRoom(s).id === room.id)
  const { byItem, ofRoom } = useRoomIssues(room, items)
  const problem = ofRoom.length > 0 || Object.keys(byItem).length > 0
  return (
    <button className="row" aria-pressed={picked} onClick={() => useStore.getState().pickRoom(room.id)}>
      <span>{room.name}<small className={problem ? 'bad' : ''}>{problem ? 'Needs a fix' : items.length ? `${items.length} items` : 'Empty'}</small></span>
      {showPrice && <b>{inr(roomPrice(room, items, city))}</b>}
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
      <div className="sources">Price from
        <ul>{PRICE_PARTS[item.type][item.level].map((p) => <li key={p.url + p.name}><a href={p.url} target="_blank" rel="noreferrer">{p.name}</a>, {inr(p.price)}</li>)}</ul>
      </div>
    </div>
  )
}

function RoomEditor({ room }: { room: RoomPlan }) {
  const items = useRoomItems(room.id), { wall, floor } = useStore((s) => s.design.finishes[room.id])
  const selected = useStore((s) => s.selected), city = useStore((s) => s.city)
  const { select, add, finish } = useStore.getState()
  const { byItem, ofRoom } = useRoomIssues(room, items)
  const canAdd = ITEM_TYPES.filter((t) => suits(room, CATALOGUE[t].rooms)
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
                {selected === i.id && <b>{inr(itemPrice(i, city))}</b>}
              </button>
              {byItem[i.id] && <p className="issue">{[...new Set(byItem[i.id])].join('. ')}</p>}
              {selected === i.id && <Editor item={i} />}
            </li>
          ))}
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
      </section>
    </>
  )
}

/** Pick a room and change it by hand. Needs no AI and no login. */
export function RoomTools() {
  const room = useStore(currentRoom), rooms = useStore((s) => s.design.rooms)
  return (
    <>
      <section>
        <h2>Rooms</h2>
        <div className="rooms">{rooms.filter(isFurnished).map((r) => <RoomButton key={r.id} room={r} />)}</div>
        <p className="note">{rooms.filter((r) => !isFurnished(r)).map((r) => r.name).join(', ')}: shown, but not furnished.</p>
      </section>
      <RoomEditor room={room} />
    </>
  )
}
