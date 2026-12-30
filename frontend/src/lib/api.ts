import { loginToken } from './login'

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = await loginToken()
  const res = await fetch(path, {
    method,
    headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  }).catch(() => null)
  if (res?.status === 204) return undefined as T
  const answer = await res?.json().catch(() => null)
  if (res?.ok && answer) return answer
  throw new Error(typeof answer?.detail === 'string' ? answer.detail : 'The design service is not running. You can still edit the rooms yourself.')
}

/** Ask the backend for something. These throw an Error with a message that can be shown to the user. */
export const get = <T>(path: string) => request<T>('GET', path)
export const post = <T>(path: string, body: unknown) => request<T>('POST', path, body)
export const remove = (path: string) => request<void>('DELETE', path)
