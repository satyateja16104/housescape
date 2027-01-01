import { useState } from 'react'
import { usePlanDraft } from '../lib/planDraft'
import { ConfirmPlan } from '../ui/ConfirmPlan'
import { PageLink } from '../ui/PageLink'
import { PlanEditor } from '../ui/PlanEditor'
import { PlanTools } from '../ui/PlanTools'

const LEGEND = [['main-door', 'Main door'], ['door', 'Door'], ['gap', 'Gap without a door'], ['window', 'Window']]

/** Correct the plan that was read from a picture, before anything is designed with it. */
export function PlanPage() {
  const draft = usePlanDraft((s) => s.draft), picture = usePlanDraft((s) => s.picture), canUndo = usePlanDraft((s) => s.past.length > 0)
  const [large, setLarge] = useState(false), { undo } = usePlanDraft.getState()
  if (!draft) return (
    <main className="page">
      <h1>Check your floor plan</h1>
      <p>There is no plan to check yet. <PageLink to="/">Upload one on the home page</PageLink></p>
    </main>
  )
  return (
    <div className="app plan-page">
      <main>
        <header>
          <div className="title"><h1>Check your floor plan</h1><p>Pick a room, door or window to correct it. Drag it, or the walls of the picked room.</p></div>
          <button onClick={undo} disabled={!canUndo}>Undo</button>
        </header>
        <div className="drawings">
          {picture && <button aria-pressed={large} title={large ? 'Show the plan again' : 'Make it larger'} onClick={() => setLarge(!large)}><img src={picture} alt="The plan that you uploaded" /></button>}
          {!(picture && large) && <PlanEditor draft={draft} />}
        </div>
        <ul className="legend">{LEGEND.map(([type, name]) => <li key={type} className={type}><i />{name}</li>)}</ul>
      </main>
      <aside><ConfirmPlan draft={draft} /><PlanTools draft={draft} /></aside>
    </div>
  )
}
