import { useState } from 'react'

/** Runs one request at a time, and keeps what it says when it is over. */
export function useAction() {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('')
  const run = async (action: () => Promise<string>) => {
    setBusy(true); setError(''); setMessage('')
    try {
      setMessage(await action())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, message, error, run }
}
