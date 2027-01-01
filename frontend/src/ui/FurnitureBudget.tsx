import { isFurnished } from '../data/flat'
import { cityFactor, flatPrice, inr, roomPrice } from '../lib/cost'
import { itemsIn, useStore } from '../store'
import { CityField } from './CityField'
import { PriceNote } from './PriceNote'

/** What the furniture costs. Closed at first: the 3D design comes first. */
export function FurnitureBudget() {
  const design = useStore((s) => s.design), budget = useStore((s) => s.budget), city = useStore((s) => s.city)
  const { set } = useStore.getState()
  const total = flatPrice(design, city), left = budget - total, { factor, known } = cityFactor(city)
  return (
    <section className={left < 0 ? 'cost over' : 'cost'}>
      <details>
        <summary>Furniture budget</summary>
        <p className="total" aria-live="polite">{inr(total)}</p>
        <div className="bar"><i style={{ width: `${Math.min(100, budget ? (total / budget) * 100 : 100)}%` }} /></div>
        <p className="left">{left < 0 ? `${inr(-left)} over budget` : `${inr(left)} left`}</p>
        <div className="fields">
          <label>Budget (₹)
            <input id="budget" type="number" min={0} step={10000} value={budget || ''} onChange={(e) => set({ budget: Math.max(0, Number(e.target.value)) })} />
          </label>
          <CityField value={city} onChange={(value) => set({ city: value })} />
        </div>
        <ul className="items">
          {design.rooms.filter(isFurnished).map((r) => <li key={r.id} className="row"><span>{r.name}</span><b>{inr(roomPrice(r, itemsIn(design.items, r.id), city))}</b></li>)}
        </ul>
        <p className="note">
          Furniture and wall paint, without the floors and the television. {known ? (factor > 1 ? `Made-to-order work costs about ${Math.round((factor - 1) * 100)}% more here. ` : '') : 'Average prices used for your city. '}
          <PriceNote />
        </p>
      </details>
    </section>
  )
}
