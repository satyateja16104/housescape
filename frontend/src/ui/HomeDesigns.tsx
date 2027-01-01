import { useAction } from '../lib/action'
import { remove } from '../lib/api'
import type { Home } from '../lib/homes'
import { openDesign, startDesign, type Project } from '../lib/projects'
import { emptyDesign } from '../store'
import { DesignCard } from './DesignCard'
import { SavedDetails } from './SavedDetails'

/** One home with its saved designs. Without a home they are of the sample flat, which cannot be deleted. */
export function HomeDesigns({ home, projects, onChange }: { home: Home | null; projects: Project[]; onChange: () => Promise<void> }) {
  const { busy, error, run } = useAction()
  const deleteHome = ({ id, name }: Home) => {
    const designs = projects.length ? ` and its ${projects.length === 1 ? 'saved design' : `${projects.length} saved designs`}` : ''
    if (window.confirm(`Delete ${name}${designs}? This cannot be undone.`)) void run(async () => { await remove(`/api/homes/${id}`); await onChange(); return '' })
  }
  return (
    <section>
      <div className="heading">
        <h2>{home?.name ?? 'Sample flat'}</h2>
        {home && <div className="actions">
          <button onClick={() => startDesign(emptyDesign(home.rooms))}>New design</button>
          <button className="danger" disabled={busy} onClick={() => deleteHome(home)}>Delete home</button>
        </div>}
      </div>
      {error && <p className="issue" role="alert">{error}</p>}
      {projects.length === 0 && <p>No designs for this home yet.</p>}
      <ul className="cards">
        {projects.map((p) => (
          <DesignCard key={p.id} project={p} onPick={() => openDesign(p, p.latest)}><SavedDetails project={p} onChange={onChange} /></DesignCard>
        ))}
      </ul>
    </section>
  )
}
