import { create } from 'zustand'
import { loginToken } from './login'

/** An answer that says no. Its message can be shown to the user. */
export class Refused extends Error {
  status: number | undefined
  constructor(message: string, status?: number) { super(message); this.status = status }
}

/** Where the backend is. Empty when it has the same address as the page. */
const BACKEND = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

// The free host puts the backend to sleep after 15 minutes without a request, and needs about a minute to wake it up.
const MAY_SLEEP_AFTER = 10 * 60_000, WAKES_WITHIN = 90_000, NO_ANSWER_AFTER = 20_000, ASK_AGAIN_AFTER = 3000, SHOW_AFTER = 4000 // ms
/** True when people have to wait because the backend is waking up. */
export const useWaking = create<{ waking: boolean }>()(() => ({ waking: false }))
let lastChecked = -Infinity, wakingUp: Promise<void> | null = null

/** null when the backend did not answer. While it wakes up, its host may answer instead. */
async function reach(path: string, options?: RequestInit): Promise<Response | null> {
  const res = await fetch(BACKEND + path, options).catch(() => null)
  if (!res || ([502, 503, 504].includes(res.status) && !res.headers.get('Content-Type')?.includes('json'))) return null
  lastChecked = Date.now()
  return res
}

async function untilAwake() {
  const started = Date.now(), show = setTimeout(() => useWaking.setState({ waking: true }), SHOW_AFTER)
  while (!(await reach('/api/health', { signal: AbortSignal.timeout(NO_ANSWER_AFTER) })) && Date.now() - started < WAKES_WITHIN) {
    await new Promise((resolve) => setTimeout(resolve, ASK_AGAIN_AFTER))
  }
  lastChecked = Date.now() // also after giving up, so that the next requests fail at once
  clearTimeout(show)
  useWaking.setState({ waking: false })
}

/** Waits until the backend is awake, or gives up. Other requests are sent only once, so that nothing is done twice. */
export async function wake(): Promise<void> {
  if (Date.now() - lastChecked < MAY_SLEEP_AFTER) return
  await (wakingUp ??= untilAwake().finally(() => { wakingUp = null }))
}

async function send(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  await wake()
  const token = await loginToken()
  const res = await reach(path, {
    method, signal,
    headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  })
  if (res?.ok) return res
  const answer = await res?.json().catch(() => null)
  throw new Refused(typeof answer?.detail === 'string' ? answer.detail : 'The design service is not running. You can still edit the rooms yourself.', res?.status)
}

/** Ask the backend for something. These throw Refused. */
export const get = async <T>(path: string): Promise<T> => (await send('GET', path)).json()
export const post = async <T>(path: string, body: unknown): Promise<T> => (await send('POST', path, body)).json()
export const put = async <T>(path: string): Promise<T> => (await send('PUT', path)).json()
export const remove = async (path: string): Promise<void> => { await send('DELETE', path) }

const SILENT_FOR = 15000 // ms; the server sends something every 5 seconds (jobs.py)

/** Server-Sent Events. Read with fetch, because EventSource cannot send the login token.
 * Throws when nothing comes: a lost connection does not always say so. */
export async function* events<T>(path: string, signal: AbortSignal): AsyncGenerator<T> {
  const res = await send('GET', path, undefined, signal)
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
  let silence = 0
  try {
    for (let text = ''; ;) {
      const { done, value } = await Promise.race([reader.read(), new Promise<never>((_, reject) => {
        silence = window.setTimeout(() => reject(new Refused('The connection was lost.')), SILENT_FOR)
      })])
      clearTimeout(silence)
      if (done) return
      const parts = (text + value).split('\n\n')
      text = parts.pop()! // not complete yet
      for (const part of parts) if (part.startsWith('data: ')) yield JSON.parse(part.slice(6))
    }
  } finally {
    clearTimeout(silence)
    void reader.cancel().catch(() => {})
  }
}
