import { useState, type ReactNode } from 'react'
import { KIND_NAMES, ROOM_SIZE, type RoomKind, type Side } from '../data/flat'
import { usePlanDraft } from '../lib/planDraft'
import {
  addOpening, addRoom, changeOpening, changeRoom, moveWall, neighbours, OPPOSITE, removeOpening, removeRoom, roomWith, setScale, SIDES, spanOf, swapDoorAndGap,
  type Draft, type DraftOpening, type DraftRoom,
} from '../lib/planEdits'

const SIDE_NAMES: Record<Side, string> = { N: 'top', E: 'right', S: 'bottom', W: 'left' }
const STEP = 0.1 // metres
const NOT_IN_NAMES = /[^\p{L}\p{N}_ .,&/()'+-]/gu // design_format.py refuses them

/** A length that counts when the user leaves the field or presses Enter. */
function LengthField({ label, value, onDone }: { label: string; value: number; onDone: (metres: number) => void }) {
  const done = (text: string) => { if (Number(text) > 0 && Number(text) !== value) onDone(Number(text)) }
  return (
    <label>{label}
      <input key={value} type="number" min={ROOM_SIZE[0]} max={ROOM_SIZE[1]} step={0.01} defaultValue={value}
        onBlur={(e) => done(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') done(e.currentTarget.value) }} />
    </label>
  )
}

/** What an opening is, seen from one of its rooms. */
function describe(draft: Draft, o: DraftOpening, from: string) {
  const other = o.leadsTo && roomWith(draft, o.room === from ? o.leadsTo : o.room), side = SIDE_NAMES[o.room === from ? o.side : OPPOSITE[o.side]]
  if (other) return `${o.type === 'gap' ? 'Gap to' : 'Door to'} ${other.name}, ${side}`
  return `${o.type === 'window' ? 'Window' : 'Main door'}, ${side}`
}

type New = 'door' | 'gap' | 'window' | 'mainDoor' | 'room'
const NEW: Record<New, string> = { door: 'Door to another room', gap: 'Gap without a door', window: 'Window', mainDoor: 'Main door', room: 'Room that is missing' }

function AddForm({ draft, room }: { draft: Draft; room: DraftRoom }) {
  const [what, setWhat] = useState<New>('door'), [where, setWhere] = useState('0')
  const { edit, select } = usePlanDraft.getState()
  const places: { side: Side; leadsTo?: string; text: string }[] = what === 'door' || what === 'gap'
    ? neighbours(draft, room.key).map(({ room: r, side }) => ({ side, leadsTo: r.key, text: `${r.name}, ${SIDE_NAMES[side]}` }))
    : SIDES.map((side) => ({ side, text: `${SIDE_NAMES[side]} ${what === 'room' ? 'side' : 'wall'}` }))
  const place = places[Number(where)] ?? places[0]
  const add = () => {
    if (what === 'room') {
      const made = addRoom(draft, room.key, place.side)
      edit(made.draft)
      select(made.key)
      return
    }
    const made = addOpening(draft, { type: what === 'mainDoor' ? 'door' : what, room: room.key, side: place.side, leadsTo: place.leadsTo })
    edit(made.draft)
    select(room.key, made.key)
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); add() }}>
      <h2>Add to {room.name}</h2>
      <label>What
        <select value={what} onChange={(e) => { setWhat(e.target.value as New); setWhere('0') }}>{Object.entries(NEW).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
      </label>
      <label>Where
        <select value={where} onChange={(e) => setWhere(e.target.value)} disabled={!place}>{places.map((p, n) => <option key={p.text} value={n}>{p.text}</option>)}</select>
      </label>
      {!place && <p className="note">No other room is behind a wall of this one.</p>}
      <div className="actions"><button disabled={!place}>Add</button></div>
    </form>
  )
}

function ScaleForm({ draft, room }: { draft: Draft; room: DraftRoom }) {
  const [error, setError] = useState(''), scaleKnown = usePlanDraft((s) => s.scaleKnown), { edit } = usePlanDraft.getState()
  const scale = (size: 'w' | 'd', text: FormDataEntryValue | null) => {
    const scaled = Number(text) > 0 ? setScale(draft, room.key, size, Number(text)) : null
    setError(scaled ? '' : 'With this size, a room would be too small or too large.')
    if (!scaled) return
    edit(scaled, true)
  }
  return (
    <details open={!scaleKnown}>
      <summary>Set the scale of the whole flat</summary>
      <form onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        scale(form.get('size') as 'w' | 'd', form.get('metres'))
      }}>
        <p className="note">If you know one real size of {room.name}, every room is resized with it.</p>
        <div className="fields">
          <label>Known size<select name="size"><option value="w">Width</option><option value="d">Depth</option></select></label>
          <label>In metres<input name="metres" type="number" min={ROOM_SIZE[0]} max={ROOM_SIZE[1]} step={0.01} required /></label>
        </div>
        {error && <p className="issue" role="alert">{error}</p>}
        <div className="actions"><button>Resize the flat</button></div>
      </form>
    </details>
  )
}

function OpeningEditor({ draft, opening }: { draft: Draft; opening: DraftOpening }) {
  const { edit } = usePlanDraft.getState(), span = spanOf(draft, opening)
  const change = (from: number, to: number) => span && edit(changeOpening(draft, opening.key, { from: span[0] + from, to: span[1] + to }))
  const button = (text: string, from: number, to: number): ReactNode => <button onClick={() => change(from, to)}>{text}</button>
  const across = opening.side === 'N' || opening.side === 'S'
  return (
    <div className="editor">
      {span && <small>{(span[1] - span[0]).toFixed(2)} m wide</small>}
      <div className="actions">
        {button(across ? 'Left' : 'Up', -STEP, -STEP)}{button(across ? 'Right' : 'Down', STEP, STEP)}
        {button('Narrower', STEP / 2, -STEP / 2)}{button('Wider', -STEP / 2, STEP / 2)}
        {opening.leadsTo && <button onClick={() => edit(swapDoorAndGap(draft, opening.key))}>{opening.type === 'gap' ? 'Make it a door' : 'Make it a gap'}</button>}
        <button className="danger" onClick={() => edit(removeOpening(draft, opening.key))}>Remove</button>
      </div>
    </div>
  )
}

function RoomEditor({ draft, room, openingKey }: { draft: Draft; room: DraftRoom; openingKey: string | null }) {
  const { edit, select } = usePlanDraft.getState(), { key } = room
  return (
    <>
      <section>
        <h2>{room.name}</h2>
        <label>Name
          <input maxLength={40} value={room.name} onChange={(e) => edit(changeRoom(draft, key, { name: e.target.value.replace(NOT_IN_NAMES, '') }))} />
        </label>
        <label>Kind of room
          <select value={room.kind} onChange={(e) => edit(changeRoom(draft, key, { kind: e.target.value as RoomKind }))}>
            {Object.entries(KIND_NAMES).map(([kind, name]) => <option key={kind} value={kind}>{name}</option>)}
          </select>
        </label>
        <div className="fields">
          <LengthField label="Width in metres" value={room.w} onDone={(w) => edit(moveWall(draft, key, 'E', w - room.w))} />
          <LengthField label="Depth in metres" value={room.d} onDone={(d) => edit(moveWall(draft, key, 'S', d - room.d))} />
        </div>
        <p className="note">A new size moves the right or bottom wall. You can also drag the walls in the drawing.</p>
        <ul className="items">
          {draft.openings.filter((o) => o.room === key || o.leadsTo === key).map((o) => (
            <li key={o.key} className={o.key === openingKey ? 'open' : ''}>
              <button className="row" aria-expanded={o.key === openingKey} onClick={() => select(key, o.key === openingKey ? null : o.key)}>
                <span>{describe(draft, o, key)}{!spanOf(draft, o) && <small className="bad">Does not fit here any more</small>}</span>
              </button>
              {o.key === openingKey && <OpeningEditor draft={draft} opening={o} />}
            </li>
          ))}
        </ul>
        <div className="actions">
          <button className="danger" disabled={draft.rooms.length === 1} onClick={() => { edit(removeRoom(draft, key)); select(null) }}>Remove room</button>
        </div>
      </section>
      <section><AddForm key={key} draft={draft} room={room} /></section>
      <section><ScaleForm key={key} draft={draft} room={room} /></section>
    </>
  )
}

/** Pick a room or an opening and correct it. */
export function PlanTools({ draft }: { draft: Draft }) {
  const shown = usePlanDraft((s) => s.room), opening = usePlanDraft((s) => s.opening), { select } = usePlanDraft.getState()
  const pick = (key: string, panel: HTMLElement) => { // what can be corrected is above the list
    select(key)
    panel.scrollTo({ top: 0 })
    panel.scrollIntoView() // on a phone the whole page scrolls
  }
  const room = roomWith(draft, shown ?? '') // gone after undo, if it was new
  return (
    <>
      {room && <RoomEditor draft={draft} room={room} openingKey={opening} />}
      <section>
        <h2>Rooms</h2>
        <div className="rooms">
          {draft.rooms.map((r) => (
            <button key={r.key} className="row" aria-pressed={r === room} onClick={(e) => pick(r.key, e.currentTarget.closest('aside')!)}>
              <span>{r.name}<small>{KIND_NAMES[r.kind]}, {r.w.toFixed(2)} × {r.d.toFixed(2)} m</small></span>
            </button>
          ))}
        </div>
      </section>
    </>
  )
}
