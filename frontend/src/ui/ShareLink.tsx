import { useState } from 'react'
import { shareLink } from '../lib/share'

/** The view-only link of a project: make it, copy it, turn it off. */
export function ShareLink({ code, busy, onTurnOn, onTurnOff }: { code: string | null; busy: boolean; onTurnOn: () => void; onTurnOff: () => void }) {
  const [copied, setCopied] = useState('Copy link')
  if (!code) return <div className="actions"><button disabled={busy} onClick={onTurnOn}>Make a view-only link</button></div>
  const link = shareLink(code)
  const copy = () => navigator.clipboard.writeText(link).then(() => setCopied('Copied'), () => setCopied('Select the link to copy it'))
  return (
    <div>
      <label>View-only link
        <input readOnly value={link} onFocus={(e) => e.target.select()} />
      </label>
      <p className="note">Anyone with this link sees the latest saved version, its name and cost, but not your budget. They cannot change it.</p>
      <div className="actions">
        <button onClick={() => void copy()}>{copied}</button>
        <button className="danger" disabled={busy} onClick={onTurnOff}>Turn link off</button>
      </div>
    </div>
  )
}
