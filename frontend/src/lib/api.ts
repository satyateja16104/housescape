import { loginToken } from './login'

/** An answer that says no. Its message can be shown to the user. */
export class Refused extends Error {
  status: number | undefined
  constructor(message: string, status?: number) { super(message); this.status = status }
}

async function send(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  const token = await loginToken()
  const res = await fetch(path, {
    method, signal,
    headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  }).catch(() => null)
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
