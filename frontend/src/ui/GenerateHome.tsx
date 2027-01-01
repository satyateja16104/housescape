import { useState } from 'react'
import home3d from '../assets/home-3d.webp'
import { STARTER } from '../data/starterDesign'
import { useAction } from '../lib/action'
import { sameDesign } from '../lib/changes'
import { useDraft } from '../lib/draft'
import { listHomes } from '../lib/homes'
import { furnish, useLoaded } from '../lib/projects'
import { emptyDesign, useStore } from '../store'
import { PageLink } from './PageLink'
import { PromptNote } from './PromptNote'
import { UploadPlan } from './UploadPlan'

const SAMPLE = 'sample'

/** The first thing on the home page: choose a home or upload its plan, say what you need, and watch it being made in the 3D editor. */
export function GenerateHome() {
  const [text, setText] = useDraft('brief') // the same text as in the editor
  const { data: homes, error: notLoaded, reload } = useLoaded(listHomes), [picked, setPicked] = useState<string | null>(null)
  const { busy, error, run } = useAction()
  const started = useStore((s) => s.project !== null || !sameDesign(s.design, STARTER))
  const home = homes?.find((h) => h.id === (picked ?? homes[0].id)) // the newest, until another is picked
  const generate = () => run(async () => {
    await furnish(text, home ? emptyDesign(home.rooms) : STARTER)
    return ''
  })
  return (
    <section className="generate-home">
      <div>
        <h1>What should your home feel like?</h1>
        <UploadPlan />
        <form onSubmit={(e) => { e.preventDefault(); void generate() }}>
          {homes && homes.length > 0 && (
            <label>Home to design
              <select value={home?.id ?? SAMPLE} onChange={(e) => setPicked(e.target.value)}>
                {homes.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                <option value={SAMPLE}>Sample flat</option>
              </select>
            </label>
          )}
          <label htmlFor="home-brief">{homes?.length ? 'Describe it, and get it in 3D in about a minute.' : 'Or try it with our sample flat: describe it, and get it in 3D in about a minute.'}</label>
          <textarea id="home-brief" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="A calm home for two: a big sofa, a reading corner, and a desk in the second bedroom" />
          <div className="actions">
            <button className="accept" disabled={busy || !homes || text.trim().length < 3}>{busy ? 'Starting…' : 'Generate my 3D home'}</button>
            {started && <PageLink to="/design" className="button">Continue your last design</PageLink>}
          </div>
        </form>
        {!homes && notLoaded && <div role="alert">
          <p className="issue">Your homes could not be loaded, so nothing can be generated yet. {notLoaded}</p>
          <button onClick={() => void reload()}>Try again</button>
        </div>}
        {error && <p className="issue" role="alert">{error}</p>}
        <p className="note"><PromptNote /></p>
      </div>
      <img src={home3d} width={1200} height={1200} alt="A flat with two bedrooms in 3D, seen from above, with furniture in every room" />
    </section>
  )
}
