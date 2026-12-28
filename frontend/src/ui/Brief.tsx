import { useState } from 'react'
import { LIVING } from '../data/flat'
import { flatPrice, roomPrice } from '../lib/cost'
import { itemsIn, useStore, type Finish, type Item } from '../store'

interface Answer { ok: boolean; design: { items: Omit<Item, 'room'>[] } & Finish; summary: string; problems: string[]; left_out: string[]; note: string | null; needs: { not_available: string[] } }

async function askForDesign(brief: string, budget: number, city: string): Promise<Answer> {
  const res = await fetch('/api/design', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brief, budget, city }),
  }).catch(() => null)
  const body = await res?.json().catch(() => null)
  if (res?.ok && body) return body
  throw new Error(typeof body?.detail === 'string' ? body.detail : 'The design service is not running. You can still edit the room yourself.')
}

export function Brief() {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<Answer | null>(null), [error, setError] = useState('')

  const submit = async () => {
    const { design, budget, city, edit, select, pickRoom } = useStore.getState()
    const otherRooms = flatPrice(design.items, city) - roomPrice(LIVING, itemsIn(design.items, LIVING.id), city)
    setBusy(true); setError(''); setAnswer(null)
    try {
      const a = await askForDesign(text.trim(), Math.max(0, Math.round(budget - otherRooms)), city)
      select(null)
      pickRoom(LIVING.id)
      const { items, wall, floor } = a.design
      edit((d) => ({ // one undo step brings the old room back
        items: [...d.items.filter((i) => i.room !== LIVING.id), ...items.map((i) => ({ ...i, id: `living-${i.id}`, room: LIVING.id }))],
        finishes: { ...d.finishes, [LIVING.id]: { wall, floor } },
      }))
      setAnswer(a)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <h2>Describe your living room</h2>
      <form onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <textarea id="brief" aria-label="What you need" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="A cosy room for two, with a sofa, a TV unit and a place to read" />
        <button className="primary" disabled={busy || text.trim().length < 3}>{busy ? 'Designing…' : 'Design it'}</button>
      </form>
      <div aria-live="polite">
        {busy && <p className="note">Usually a few seconds. It can take a few minutes when the backup AI on this computer has to help.</p>}
        {error && <p className="issue">{error}</p>}
        {answer && <>
          {/* the AI may praise a design that failed the checks */}
          {answer.ok && <p className="answer">{answer.summary}</p>}
          {!answer.ok && <p className="issue">This design does not meet every rule: {answer.problems.join('. ')}.</p>}
          {answer.note && <p className="issue">{answer.note}</p>}
          {answer.left_out.length > 0 && <p className="note">No room for: {answer.left_out.join(', ')}.</p>}
          {answer.needs.not_available.length > 0 && <p className="note">Not in the catalogue: {answer.needs.not_available.join(', ')}.</p>}
        </>}
      </div>
      <p className="note">Replaces the living room furniture, using what the other rooms leave of the budget. Undo brings it back. Google may use this text to improve its products, so leave out names and addresses.</p>
    </section>
  )
}
