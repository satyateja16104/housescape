import { useEffect, useState } from 'react'
import { useAction } from '../lib/action'
import { post } from '../lib/api'
import { flatPrice, inr } from '../lib/cost'
import { listProjects } from '../lib/projects'
import { useStore } from '../store'
import { PageLink } from './PageLink'

/** Saves the design on screen, as a new project or as a version of the one that is open. */
export function SaveDesign() {
  const open = useStore((s) => s.project), { set } = useStore.getState()
  const [text, setText] = useState('')
  const { busy, message, error, run } = useAction()

  useEffect(() => { void listProjects().catch(() => {}) }, []) // closes a project that was deleted in another browser

  const save = () => run(async () => {
    const { design, budget, city } = useStore.getState(), total = inr(flatPrice(design, city)), typed = text.trim()
    const version = { design, budget: Math.round(budget), city, label: open && typed ? `${typed}, ${total}` : total }
    set({ project: await post<{ id: string; name: string }>(open ? `/api/projects/${open.id}/versions` : '/api/projects', open ? version : { ...version, name: typed }) })
    setText('')
    return 'Saved.'
  })

  return (
    <section>
      <h2>Save this design</h2>
      <form onSubmit={(e) => { e.preventDefault(); void save() }}>
        <label>{open ? `Note for this version of ${open.name} (optional)` : 'Name'}
          <input id="save-as" maxLength={80} value={text} onChange={(e) => setText(e.target.value)} placeholder={open ? 'Bigger dining table' : 'Our first home'} />
        </label>
        <button className="primary" disabled={busy || (!open && !text.trim())}>{busy ? 'One moment…' : open ? 'Save version' : 'Save'}</button>
      </form>
      {open && <button className="link" onClick={() => { set({ project: null }); setText('') }}>Save as a new design instead</button>}
      <div aria-live="polite">
        {error && <p className="issue">{error}</p>}
        {message && <p className="note">{message} <PageLink to="/saved">See all saved designs</PageLink></p>}
      </div>
    </section>
  )
}
