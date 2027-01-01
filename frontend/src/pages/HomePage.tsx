import { openDesign, useProjects } from '../lib/projects'
import { DesignCard } from '../ui/DesignCard'
import { GenerateHome } from '../ui/GenerateHome'
import { PageLink } from '../ui/PageLink'

const SHOWN = 3 // saved designs; the rest are on their own page

function SavedPreview() {
  const { projects, error } = useProjects()
  return (
    <section>
      <div className="heading">
        <h2>Saved designs</h2>
        {projects && projects.length > 0 && <PageLink to="/saved">View all{projects.length > SHOWN && ` ${projects.length}`}</PageLink>}
      </div>
      {error && <p className="issue">{error}</p>}
      {!projects && !error && <p role="status">Loading your designs…</p>}
      {projects?.length === 0 && <p>The 3D homes you generate are kept here.</p>}
      <ul className="cards">
        {projects?.slice(0, SHOWN).map((p) => <DesignCard key={p.id} project={p} onPick={() => openDesign(p, p.latest)} />)}
      </ul>
    </section>
  )
}

export function HomePage() {
  return (
    <main className="page">
      <GenerateHome />
      <SavedPreview />
      <section className="price">
        <div>
          <h2>Need a price estimate?</h2>
          <p>Pick one of your designs and see what its interior work costs at market rates: false ceiling, painting, kitchen, wardrobes and more.</p>
        </div>
        <PageLink to="/estimate" className="button">Estimate the price</PageLink>
      </section>
    </main>
  )
}
