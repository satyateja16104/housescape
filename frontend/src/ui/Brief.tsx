import { useState } from 'react'
import { FURNISHED } from '../data/flat'
import { useStore, type Design } from '../store'

interface Answer { ok: boolean; design: Design; summaries: Record<string, string>; problems: string[]; left_out: string[]; note: string | null; needs: { not_available: string[] } }

async function askForDesign(brief: string, budget: number, city: string): Promise<Answer> {
  const res = await fetch('/api/design', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brief, budget, city }),
  }).catch(() => null)
  const body = await res?.json().catch(() => null)
  if (res?.ok && body) return body
  throw new Error(typeof body?.detail === 'string' ? body.detail : 'The design service is not running. You can still edit the rooms yourself.')
}

export function Brief() {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<Answer | null>(null), [error, setError] = useState('')

  const submit = async () => {
    const { budget, city, edit, select, set } = useStore.getState()
    setBusy(true); setError(''); setAnswer(null)
    try {
      const a = await askForDesign(text.trim(), Math.round(budget), city)
      select(null)
      edit(() => a.design) // one undo step brings the old flat back
      set({ view: 'flat' })
      setAnswer(a)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <h2>Describe your home</h2>
      <form onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <textarea id="brief" aria-label="What you need" rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="A warm home for a couple with a child: a sofa and a TV unit, a dining table, and a study desk in the second bedroom" />
        <button className="primary" disabled={busy || text.trim().length < 3}>{busy ? 'Designing…' : 'Design it'}</button>
      </form>
      <div aria-live="polite">
        {busy && <p className="note">Usually under a minute. It can take several minutes when the backup AI on this computer has to help.</p>}
        {error && <p className="issue">{error}</p>}
        {answer && <>
          {/* the AI may praise a design that failed the checks */}
          {answer.ok && FURNISHED.map((r) => <p key={r.id} className="answer"><b>{r.name}.</b> {answer.summaries[r.id]}</p>)}
          {!answer.ok && <p className="issue">This design does not meet every rule: {answer.problems.join('. ')}.</p>}
          {answer.note && <p className="issue">{answer.note}</p>}
          {answer.left_out.length > 0 && <p className="note">No room for: {answer.left_out.join(', ')}.</p>}
          {answer.needs.not_available.length > 0 && <p className="note">Not in the catalogue: {answer.needs.not_available.join(', ')}.</p>}
        </>}
      </div>
      <p className="note">Replaces the furniture in every room. Undo brings it back. Google may use this text to improve its products, so leave out names and addresses.</p>
    </section>
  )
}
