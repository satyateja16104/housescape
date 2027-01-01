import { groupByHome, listHomes } from '../lib/homes'
import { listProjects, startNewDesign, useLoaded } from '../lib/projects'
import { HomeDesigns } from '../ui/HomeDesigns'

const loadGroups = async () => groupByHome(...await Promise.all([listHomes(), listProjects()]))

export function SavedPage() {
  const { data: groups, error, reload } = useLoaded(loadGroups)
  return (
    <main className="page">
      <div className="heading">
        <h1>Saved designs</h1>
        <button onClick={startNewDesign}>Create a 3D design</button>
      </div>
      {error && <p className="issue">{error}</p>}
      {!groups && !error && <p role="status">Loading your designs…</p>}
      {groups?.length === 0 && <p>Nothing saved yet. A design that the AI makes is saved here by itself.</p>}
      {groups?.map(({ home, projects }) => <HomeDesigns key={home?.id ?? 'sample'} home={home} projects={projects} onChange={reload} />)}
    </main>
  )
}
