import { useState } from 'react'
import { FURNISHED } from '../data/flat'
import { useDraft } from '../lib/draft'
import { useJob } from '../lib/jobs'
import { useStore, type Design } from '../store'
import { JobError } from './JobError'
import { NeedsLogin } from './Login'

interface Answer { ok: boolean; design: Design; summaries: Record<string, string>; problems: string[]; left_out: string[]; note: string | null; needs: { not_available: string[] }; project: { id: string; name: string } | null; not_saved: string | null }

export function Brief() {
  const [text, setText] = useDraft('brief'), [answer, setAnswer] = useState<Answer | null>(null)
  const { busy, error, progress, run, retry } = useJob<Answer>('design', (a, _, settle) => {
    settle() // it is on screen and saved, so a refresh must not apply it again
    const { edit, select, set } = useStore.getState()
    select(null)
    edit(() => a.design) // one undo step brings the old flat back
    set({ view: 'flat', ...(a.project && { project: a.project }) })
    setAnswer(a)
  })
  const submit = () => {
    const { design, budget, city, project } = useStore.getState()
    setAnswer(null)
    return run({ brief: text.trim(), budget: Math.round(budget), city, project_id: project?.id ?? null }, design)
  }

  return (
    <section>
      <h2>Describe your home</h2>
      <form onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <textarea id="brief" aria-label="What you need" rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="A warm home for a couple with a child: a sofa and a TV unit, a dining table, and a study desk in the second bedroom" />
        <NeedsLogin to="use the AI">
          <button className="primary" disabled={busy || text.trim().length < 3}>{busy ? 'Designing…' : 'Design it'}</button>
        </NeedsLogin>
      </form>
      <div aria-live="polite">
        {busy && <p className="progress">{progress}</p>}
        {busy && <p className="note">Usually under a minute. You can close the page: the finished design will be in My designs.</p>}
        <JobError error={error} onRetry={retry} />
        {answer && <>
          {/* the AI may praise a design that failed the checks */}
          {answer.ok && FURNISHED.map((r) => <p key={r.id} className="answer"><b>{r.name}.</b> {answer.summaries[r.id]}</p>)}
          {!answer.ok && <p className="issue">This design does not meet every rule: {answer.problems.join('. ')}.</p>}
          {answer.note && <p className="issue">{answer.note}</p>}
          {answer.project && <p className="note">Saved in My designs: {answer.project.name}</p>}
          {answer.not_saved && <p className="issue">Not saved. {answer.not_saved}</p>}
          {answer.left_out.length > 0 && <p className="note">No room for: {answer.left_out.join(', ')}.</p>}
          {answer.needs.not_available.length > 0 && <p className="note">Not in the catalogue: {answer.needs.not_available.join(', ')}.</p>}
        </>}
      </div>
      <p className="note">Replaces the furniture in every room. Undo brings it back. Google may use this text to improve its products, so leave out names and addresses.</p>
    </section>
  )
}
