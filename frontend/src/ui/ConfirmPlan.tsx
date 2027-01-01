import { useEffect, useState } from 'react'
import type { RoomPlan } from '../data/flat'
import { useAction } from '../lib/action'
import { post, Refused } from '../lib/api'
import type { Home } from '../lib/homes'
import { useDraft } from '../lib/draft'
import { usePlanDraft } from '../lib/planDraft'
import { fromDraft, type Draft } from '../lib/planEdits'
import { furnish, startDesign } from '../lib/projects'
import { emptyDesign } from '../store'
import { PromptNote } from './PromptNote'

const PAUSE = 300 // ms without a change before the plan is checked

/** `rooms` is the plan as it should be saved; null if the check could not be done. */
interface Checked { draft: Draft; rooms: RoomPlan[] | null; problems: string[] }

/** What the backend says about the plan. `draft` tells whether it is about the plan as it is now. */
function useCheck(draft: Draft): Checked | null {
  const [checked, setChecked] = useState<Checked | null>(null)
  useEffect(() => {
    let current = true
    const timer = setTimeout(async () => {
      const result = await post<Omit<Checked, 'draft'>>('/api/homes/check', { rooms: fromDraft(draft) }).catch((e: Error) => (
        { rooms: null, problems: [e instanceof Refused && e.status === 422 ? 'The flat is too large, or has too many rooms' : e.message] }
      ))
      if (current) setChecked({ draft, ...result })
    }, PAUSE)
    return () => { current = false; clearTimeout(timer) }
  }, [draft])
  return checked
}

/** What is still wrong, and the button that makes this plan a home. It stays off until nothing is. */
export function ConfirmPlan({ draft }: { draft: Draft }) {
  const notes = usePlanDraft((s) => s.notes), scaleKnown = usePlanDraft((s) => s.scaleKnown)
  const checked = useCheck(draft), [name, setName] = useState('My home'), { busy, error, run } = useAction()
  const [brief, setBrief] = useDraft('brief'), described = brief.trim().length >= 3 // the same text as on the home page and in the editor
  const problems = [...(scaleKnown ? [] : ['The sizes are a guess: pick a room whose size you know, and set the scale']), ...(checked?.problems ?? [])]
  const ready = checked?.draft === draft && checked.rooms !== null && problems.length === 0
  const confirm = () => run(async () => {
    const home = await post<Home>('/api/homes', { name: name.trim(), rooms: checked!.rooms })
    const flat = emptyDesign(home.rooms)
    // the home is saved either way; in the editor the text is still there to try again
    if (described) await furnish(brief, flat).catch(() => startDesign(flat))
    else startDesign(flat)
    usePlanDraft.getState().clear()
    return ''
  })
  return (
    <section>
      <h2>{problems.length ? 'Still to correct' : checked ? 'This plan can be used' : 'Checking the plan…'}</h2>
      <ul aria-live="polite">{problems.map((text) => <li key={text} className="issue">{text}</li>)}</ul>
      {notes.length > 0 && <details><summary>Left out when the picture was read</summary><ul>{notes.map((text) => <li key={text} className="note">{text}</li>)}</ul></details>}
      <form onSubmit={(e) => { e.preventDefault(); void confirm() }}>
        <label>Name of this home<input maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>What should it feel like? (optional)
          <textarea rows={3} maxLength={1000} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="A calm home for two, with a big sofa and a desk" />
        </label>
        <button className="primary" disabled={!ready || busy || !name.trim()}>{busy ? 'One moment…' : described ? 'Use this plan and furnish it' : 'Use this plan'}</button>
      </form>
      {error && <p className="issue" role="alert">{error}</p>}
      <p className="note">Compare every room with your own plan first. It cannot be changed after this. {described && <PromptNote />}</p>
    </section>
  )
}
