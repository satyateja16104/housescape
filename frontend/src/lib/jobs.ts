import { useState } from 'react'
import { get, post } from './api'

interface Job<T> { status: 'waiting' | 'running' | 'done' | 'failed'; result: T | null; error: string | null }

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Asks every second and a half until the job is over. A few missed answers are fine: the job goes on without us. */
async function finished<T>(id: string): Promise<Job<T>> {
  for (let missed = 0; ; await pause(1500)) {
    try {
      const job = await get<Job<T>>(`/api/jobs/${id}`)
      if (job.status === 'done' || job.status === 'failed') return job
      missed = 0
    } catch (e) {
      if (++missed > 5) throw e
    }
  }
}

/** An AI request that runs in the background. `run` and `retry` return its result, or null if it failed. */
export function useJob<T>(path: string) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [failed, setFailed] = useState<string | null>(null)

  const follow = async (start: Promise<{ id: string }>) => {
    setBusy(true); setError(''); setFailed(null)
    try {
      const { id } = await start, job = await finished<T>(id)
      if (job.status === 'done') return job.result
      setFailed(id); setError(job.error ?? '')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
    return null
  }
  return {
    busy, error,
    run: (body: unknown) => follow(post(path, body)),
    /** Only there when a job failed. */
    retry: failed ? () => follow(post(`/api/jobs/${failed}/retry`, {})) : null,
  }
}
