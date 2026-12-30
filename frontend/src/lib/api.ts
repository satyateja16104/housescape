import { loginToken } from './login'

/** Ask the backend for something. Throws an Error with a message that can be shown to the user. */
export async function post<T>(path: string, body: unknown): Promise<T> {
  const token = await loginToken()
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  }).catch(() => null)
  const answer = await res?.json().catch(() => null)
  if (res?.ok && answer) return answer
  throw new Error(typeof answer?.detail === 'string' ? answer.detail : 'The design service is not running. You can still edit the rooms yourself.')
}
