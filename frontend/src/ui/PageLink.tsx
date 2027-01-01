import type { ReactNode } from 'react'
import { go, useRoute, type Page } from '../lib/route'

/** A link to another page of the app. It opens in a new tab like any other link, but does not reload this one. */
export function PageLink({ to, className, children }: { to: Page; className?: string; children: ReactNode }) {
  const here = useRoute((s) => s.page === to)
  return (
    <a href={to} className={className} aria-current={here ? 'page' : undefined} onClick={(e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      go(to)
    }}>{children}</a>
  )
}
