import { useEffect, useState } from 'react'
import { CATALOGUE, LEVELS } from './data/catalogue'
import { isFurnished } from './data/flat'
import { get } from './lib/api'
import { flatPrice, inr, itemPrice, paintPrice } from './lib/cost'
import { Scene } from './scene/Scene'
import { currentRoom, useRoomItems, useStore, type Design, type View } from './store'
import { PriceNote } from './ui/PriceNote'
import { RoomButton } from './ui/RoomTools'
import { ViewSwitch } from './ui/ViewSwitch'

interface Shared { name: string; design: Design; city: string; saved_at: string }

const HINTS: Record<View, string> = {
  flat: 'Click a room to see what is in it. Drag to look around.',
  room: 'Drag to look around.',
  walk: 'Drag to look around. Use W A S D or the arrow keys to walk through the flat.',
}

function RoomContents() {
  const room = useStore(currentRoom), city = useStore((s) => s.city), items = useRoomItems(room.id)
  return (
    <section>
      <h2>{room.name}</h2>
      <ul className="items">
        {items.map((i) => (
          <li key={i.id}><div className="row"><span>{CATALOGUE[i.type].name}<small>{LEVELS.find((l) => l.id === i.level)!.name}</small></span><b>{inr(itemPrice(i, city))}</b></div></li>
        ))}
        <li><div className="row"><span>Wall paint<small>Walls only, with labour</small></span><b>{inr(paintPrice(room, city))}</b></div></li>
      </ul>
    </section>
  )
}

/** What people see who open a view-only link. */
export default function SharedApp({ code }: { code: string }) {
  const [shared, setShared] = useState<Shared | null>(null), [error, setError] = useState('')
  const view = useStore((s) => s.view)

  useEffect(() => {
    get<Shared>(`/api/shared/${code}`).then((found) => {
      useStore.setState({ design: found.design, city: found.city, view: 'flat' })
      setShared(found)
    }, (e: Error) => setError(e.message))
  }, [code])

  const own = <a href="/">Design your own home with Housescape</a>
  if (!shared) return (
    <div className="message">
      <h1>Housescape</h1>
      <p role="status">{error || 'Opening the design. This can take a minute if nobody was here for a while.'}</p>
      {error && <p>{own}</p>}
    </div>
  )
  return (
    <div className="app">
      <main>
        <Scene />
        <header className="toolbar">
          <div className="title"><h1>Housescape</h1><p>View only</p></div>
          <ViewSwitch />
        </header>
        <p className="hint">{HINTS[view]}</p>
      </main>
      <aside>
        <section>
          <h2>{shared.name}</h2>
          <p className="total">{inr(flatPrice(shared.design, shared.city))}</p>
          <p className="note">
            Saved on {new Date(shared.saved_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.{' '}
            <PriceNote />
          </p>
          <p className="note">{own}</p>
        </section>
        <section>
          <h2>Rooms</h2>
          <div className="rooms">{shared.design.rooms.filter(isFurnished).map((r) => <RoomButton key={r.id} room={r} showPrice />)}</div>
        </section>
        <RoomContents />
      </aside>
    </div>
  )
}
