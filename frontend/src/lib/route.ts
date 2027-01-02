import { create } from 'zustand'

const PAGES = ['/', '/design', '/saved', '/estimate', '/plan', '/privacy'] as const
export type Page = (typeof PAGES)[number]

const current = (): Page => PAGES.find((p) => p === window.location.pathname) ?? '/'

/** The page that the address asks for. An unknown address is the home page. */
export const useRoute = create<{ page: Page }>()(() => ({ page: current() }))
window.addEventListener('popstate', () => useRoute.setState({ page: current() }))

export function go(page: Page) {
  if (page !== window.location.pathname) window.history.pushState(null, '', page)
  useRoute.setState({ page })
}
