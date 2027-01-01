import { useState } from 'react'
import { findChanges } from '../lib/changes'
import { flatPrice, inr } from '../lib/cost'
import { useDraft } from '../lib/draft'
import { useJob } from '../lib/jobs'
import { useStore, type Design } from '../store'
import { JobError } from './JobError'
import { NeedsLogin } from './Login'

interface Answer { ok: boolean; design: Design; reply: string; problems: string[]; cannot: string[]; note: string | null }

const signed = (n: number) => (n > 0 ? `+${inr(n)}` : n < 0 ? `−${inr(-n)}` : inr(0))

function Proposal({ answer, base, onClose }: { answer: Answer; base: Design; onClose: (message: string) => void }) {
  const city = useStore((s) => s.city), outdated = useStore((s) => s.design !== base)
  const changes = findChanges(base, answer.design, city)
  const before = flatPrice(base.items, city), after = flatPrice(answer.design.items, city)
  const accept = () => {
    const { edit, select } = useStore.getState()
    select(null)
    edit(() => answer.design) // one undo step
    onClose('Done. Undo brings the old design back.')
  }
  return (
    <>
      {/* the AI may promise more than the checks allowed */}
      {answer.ok && <p className="answer">{answer.reply}</p>}
      {!answer.ok && <p className="issue">This does not do everything you asked. {answer.problems.join('. ')}.</p>}
      {answer.cannot.map((text) => <p key={text} className="note">{text}</p>)}
      {answer.note && <p className="issue">{answer.note}</p>}
      {changes.length === 0 && <p className="note">Nothing in the flat would change.</p>}
      {changes.length > 0 && <>
        <ul className="items changes">
          {changes.map((c) => <li key={c.id}><div className="row"><span>{c.text}<small>{c.room}</small></span><b>{signed(c.cost)}</b></div></li>)}
          <li><div className="row"><span><b>New total</b><small>Now {inr(before)}</small></span><b>{inr(after)} ({signed(after - before)})</b></div></li>
        </ul>
        {outdated && <p className="issue">The flat has changed since you asked. Ask again to get changes that fit it.</p>}
        <div className="actions">
          <button className="accept" disabled={outdated} onClick={accept}>{answer.ok ? 'Accept' : 'Accept anyway'}</button>
          <button onClick={() => onClose('')}>Reject</button>
        </div>
      </>}
    </>
  )
}

export function Chat() {
  const [text, setText] = useDraft('change'), [message, setMessage] = useState('')
  const [base, setBase] = useState<Design | null>(null) // the design that the request was about
  const [answer, setAnswer] = useState<Answer | null>(null)
  const { busy, error, run, retry } = useJob<Answer>('/api/edit')

  const show = async (job: Promise<Answer | null>) => { setMessage(''); setAnswer(null); setAnswer(await job) }
  const submit = () => {
    const { design, budget, city, room } = useStore.getState()
    setBase(design)
    return show(run({ request: text.trim(), room, budget: Math.round(budget), city, ...design }))
  }
  const close = (done: string) => { setAnswer(null); setMessage(done); if (done) setText('') }

  return (
    <section>
      <h2>Ask for a change</h2>
      <form onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <textarea id="change" aria-label="What to change" rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="Make it 1 lakh cheaper, but keep the sofa" />
        <NeedsLogin to="use the AI">
          <button className="primary" disabled={busy || text.trim().length < 3}>{busy ? 'Working it out…' : 'Suggest changes'}</button>
        </NeedsLogin>
      </form>
      <div aria-live="polite">
        <JobError error={error} onRetry={retry && (() => void show(retry()))} />
        {message && <p className="answer">{message}</p>}
        {answer && base && <Proposal answer={answer} base={base} onClose={close} />}
      </div>
      <p className="note">You see every change and its cost before anything happens. Each request is read on its own.</p>
    </section>
  )
}
