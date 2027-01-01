import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { Design } from '../store'
import { events, post, Refused } from './api'
import { useLogin } from './login'

type Step = 'choosing' | 'placing' | 'checking' | 'fixing'
interface Job<T> { status: 'waiting' | 'running' | 'done' | 'failed'; step: Step | null; result: T | null; error: string | null }
/** What the browser remembers of a request: its id, and the design on screen when it was made. */
interface Followed { id: string; base: Design }

const STEPS: Record<Step, string> = {
  choosing: 'Understanding what you need and choosing furniture…',
  placing: 'Placing the furniture…',
  checking: 'Checking walkways, doors and the budget…',
  fixing: 'Fixing what failed the checks…',
}
export const stepText = (job: Pick<Job<unknown>, 'status' | 'step'> | null) =>
  (job?.step ? STEPS[job.step] : job?.status === 'waiting' ? 'Waiting for its turn…' : 'Starting…')

const PAUSE = 1500 // ms before connecting again
const GIVE_UP_AFTER = 60 // tries in a row; the free host needs about a minute to wake up

const PREFIX = 'housescape-job-'
const remember = (kind: string, job: Followed) => localStorage.setItem(PREFIX + kind, JSON.stringify(job))
const forget = (kind: string) => localStorage.removeItem(PREFIX + kind)
const remembered = (kind: string): Followed | null => JSON.parse(localStorage.getItem(PREFIX + kind) ?? 'null')
/** When the user logs out: the next one may not see these. */
export const forgetJobs = () => Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k))

/** Follows a job until it is over. A lost connection is fine: the job goes on without us. */
async function follow<T>(id: string, onChange: (job: Job<T>) => void, signal: AbortSignal): Promise<Job<T>> {
  for (let missed = 0; ;) {
    try {
      for await (const job of events<Job<T>>(`/api/jobs/${id}/events`, signal)) {
        missed = 0
        onChange(job)
        if (job.status === 'done' || job.status === 'failed') return job
      }
    } catch (e) {
      if (signal.aborted || (e instanceof Refused && e.status === 404) || ++missed >= GIVE_UP_AFTER) throw e
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE))
    signal.throwIfAborted()
  }
}

/**
 * An AI request that runs in the background. `onResult` gets its result, also when the page was closed or refreshed
 * in between. It comes back after every refresh until `settle` is called.
 */
export function useJob<T>(kind: 'design' | 'edit', onResult: (result: T, base: Design, settle: () => void) => void) {
  const [job, setJob] = useState<Pick<Job<T>, 'status' | 'step'> | null>(null), [busy, setBusy] = useState(false)
  const [error, setError] = useState(''), [failed, setFailed] = useState<Followed | null>(null)
  const following = useRef<AbortController | null>(null), loggedIn = useLogin((s) => s.email !== null)

  /** The user has dealt with the result. */
  const settle = () => forget(kind)

  const watch = async (start: () => Promise<Followed>, resumed = false) => {
    following.current?.abort()
    const { signal } = (following.current = new AbortController())
    setBusy(true); setJob(null); setError(''); setFailed(null)
    try {
      const followed = await start()
      remember(kind, followed)
      const over = await follow<T>(followed.id, (now) => { if (!signal.aborted) setJob(now) }, signal)
      if (signal.aborted) return
      if (over.result) onResult(over.result, followed.base, settle)
      else { settle(); setFailed(followed); setError(over.error ?? '') }
    } catch (e) {
      if (signal.aborted) return
      const gone = e instanceof Refused && e.status === 404
      if (gone) settle()
      if (!(gone && resumed)) setError((e as Error).message)
    } finally {
      if (following.current?.signal === signal) setBusy(false) // not if a newer request took over
    }
  }

  // After a refresh: go on with the request that was running.
  const resume = useEffectEvent(() => {
    const followed = remembered(kind)
    if (followed) void watch(async () => followed, true)
  })
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- the browser's storage can only be read once the login is known
    if (loggedIn) resume()
    return () => following.current?.abort()
  }, [loggedIn])

  const ask = (path: string, body: unknown, base: Design) =>
    watch(async () => ({ id: (await post<{ id: string }>(path, body)).id, base }))
  return {
    busy, error, progress: stepText(job),
    run: (body: unknown, base: Design) => ask(`/api/${kind}`, body, base),
    /** Only there when a job failed. */
    retry: failed && (() => void ask(`/api/jobs/${failed.id}/retry`, {}, failed.base)),
    settle,
  }
}
