import { useState } from 'react'
import { LEVELS, type Level } from '../data/catalogue'
import { cityFactor, inr } from '../lib/cost'
import { RATES_CHECKED, totalCost, workCost, worksFor, type Range, type Work, type WorkId } from '../lib/estimate'
import { startNewDesign, useProjects, type Project } from '../lib/projects'
import { CityField } from '../ui/CityField'
import { DesignCard } from '../ui/DesignCard'

const range = ([low, high]: Range) => `${inr(low)} – ${inr(high)}`
const perUnit = ({ unit }: Work, [low, high]: Range) => `₹${low.toLocaleString('en-IN')} – ${high.toLocaleString('en-IN')} per ${unit}`
const date = new Date(RATES_CHECKED).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })

function Estimate({ project }: { project: Project }) {
  const [city, setCity] = useState(project.latest.city), [level, setLevel] = useState<Level | null>(null)
  const works = worksFor(project.latest.design)
  const [left, setLeft] = useState(() => new Set<WorkId>(works.filter((w) => w.optional).map((w) => w.id))) // left out
  const chosen = works.filter((w) => !left.has(w.id))
  const toggle = (id: WorkId) => setLeft((now) => {
    const next = new Set(now)
    if (!next.delete(id)) next.add(id)
    return next
  })
  const { factor, known } = cityFactor(city)
  return (
    <>
      <section>
        <h2>2. Pick a price range</h2>
        <p>Worked out for {project.name} from its room sizes, its fitted furniture and published market rates.</p>
        <div className="city"><CityField value={city} onChange={setCity} /></div>
        {!known && <p className="note">Average prices used for your city.</p>}
        {factor > 1 && <p className="note">Prices in this city are about {Math.round((factor - 1) * 100)}% higher, which is added on top of the rates.</p>}
        <div className="ranges" role="group" aria-label="Price range">
          {LEVELS.map((l) => (
            <button key={l.id} aria-pressed={level === l.id} onClick={() => setLevel(l.id)}>
              {l.name}<b>{range(totalCost(chosen, l.id, city))}</b>
            </button>
          ))}
        </div>
      </section>
      {level && <section>
        <h2>3. Your estimate</h2>
        <p className="total" aria-live="polite">{range(totalCost(chosen, level, city))}</p>
        <p className="note">Tick the work that your home needs.</p>
        <ul className="items works">
          {works.map((w) => (
            <li key={w.id}>
              <label className="row">
                <input type="checkbox" checked={!left.has(w.id)} onChange={() => toggle(w.id)} />
                <span>
                  {w.name}: {w.levels[level].what}
                  <small>{w.quantity.toLocaleString('en-IN')} {w.unit} at {perUnit(w, w.levels[level].rate)}. {w.covers}</small>
                </span>
                <b>{range(workCost(w, level, city))}</b>
              </label>
              <a href={w.source.url} target="_blank" rel="noreferrer">Rate from {w.source.name}</a>
            </li>
          ))}
        </ul>
        <p className="note">
          An estimate, not a quote. Rates were read on {date}; ask two or three local contractors before you decide.
          Where GST is not mentioned it may come on top, usually 18%. Sofas, beds, curtains, appliances and other things you buy yourself are not included,
          and neither are bathrooms, plumbing and a designer's fee.
        </p>
      </section>}
    </>
  )
}

export function EstimatePage() {
  const { projects, error } = useProjects(), [pickedId, setPickedId] = useState('')
  const picked = projects?.find((p) => p.id === pickedId)
  return (
    <main className="page">
      <h1>Price estimate</h1>
      <p>What the interior work of your home would cost. Furniture that you buy yourself is not part of it.</p>
      <section>
        <h2>1. Pick one of your designs</h2>
        {error && <p className="issue">{error}</p>}
        {!projects && !error && <p role="status">Loading your designs…</p>}
        {projects?.length === 0 && <>
          <p>You have no saved designs yet. Make one first, then come back for its price.</p>
          <div className="actions"><button className="accept" onClick={startNewDesign}>Create a 3D design</button></div>
        </>}
        <ul className="cards small">
          {projects?.map((p) => <DesignCard key={p.id} project={p} picked={p.id === pickedId} onPick={() => setPickedId(p.id)} />)}
        </ul>
      </section>
      {picked && <Estimate key={picked.id} project={picked} />}
    </main>
  )
}
