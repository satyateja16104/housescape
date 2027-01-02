// How the page talks to a backend that may be asleep.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.mock('./lib/login', () => ({ loginToken: async () => null }))

const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const hostPage = () => new Response('<h1>Starting</h1>', { status: 503, headers: { 'Content-Type': 'text/html' } })
let asked: string[], awakeAt: number

beforeEach(() => {
  vi.useFakeTimers(); vi.resetModules()
  asked = []; awakeAt = 0
  const started = Date.now()
  vi.stubGlobal('fetch', async (url: string, options?: RequestInit) => {
    asked.push(`${options?.method ?? 'GET'} ${url}`)
    if (Date.now() - started >= awakeAt) return answer(200, { id: '1' })
    if (asked.length % 2) throw new TypeError('Failed to fetch')
    return hostPage()
  })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

it('sends a request once, after the backend woke up, and says so meanwhile', async () => {
  awakeAt = 50_000
  const { post, useWaking } = await import('./lib/api')
  const sent = post('/api/design', {})
  await vi.advanceTimersByTimeAsync(3000); expect(useWaking.getState().waking).toBe(false)
  await vi.advanceTimersByTimeAsync(3000); expect(useWaking.getState().waking).toBe(true)
  await vi.advanceTimersByTimeAsync(50_000)
  expect(await sent).toEqual({ id: '1' })
  expect(useWaking.getState().waking).toBe(false)
  expect(asked.filter((a) => a.startsWith('POST'))).toEqual(['POST /api/design'])
})
it('asks whether it is awake once for all, and again after a long pause', async () => {
  const { get } = await import('./lib/api'), checks = () => asked.filter((a) => a.endsWith('/health')).length
  await Promise.all([get('/api/homes'), get('/api/projects')]); await get('/api/homes')
  expect(checks()).toBe(1)
  await vi.advanceTimersByTimeAsync(11 * 60_000); await get('/api/homes')
  expect(checks()).toBe(2)
})
it('gives up after a while, and then says no at once', async () => {
  awakeAt = Infinity
  const { get, useWaking } = await import('./lib/api')
  const first = get('/api/homes').catch((e: Error) => e.message)
  await vi.advanceTimersByTimeAsync(100_000)
  expect(await first).toMatch('not running'); expect(useWaking.getState().waking).toBe(false)
  await expect(get('/api/homes')).rejects.toThrow('not running')
})
it('uses the address of the backend when it has its own', async () => {
  vi.stubEnv('VITE_API_URL', 'https://api.example.com/')
  const { get } = await import('./lib/api')
  await get('/api/homes')
  expect(asked).toEqual(['GET https://api.example.com/api/health', 'GET https://api.example.com/api/homes'])
})
