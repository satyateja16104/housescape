import { lazy, Suspense, useEffect } from 'react'
import { useWaking, wake } from './lib/api'
import { useLogin } from './lib/login'
import { useRoute, type Page } from './lib/route'
import { SHARED_CODE } from './lib/share'
import { EstimatePage } from './pages/EstimatePage'
import { HomePage } from './pages/HomePage'
import { PlanPage } from './pages/PlanPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { SavedPage } from './pages/SavedPage'
import { SignInPage } from './pages/SignInPage'
import { showDemo } from './store'
import { NavBar } from './ui/NavBar'

// The 3D code is large, and only these need it.
const DemoPage = lazy(() => import('./pages/DemoPage'))
const DesignPage = lazy(() => import('./pages/DesignPage'))
const SharedApp = lazy(() => import('./SharedApp'))

const TITLES: Record<Page, string> = {
  '/': 'Housescape', '/design': '3D design · Housescape', '/saved': 'Saved designs · Housescape', '/estimate': 'Price estimate · Housescape',
  '/plan': 'Check your floor plan · Housescape', '/privacy': 'Privacy · Housescape',
}

if (!SHARED_CODE) {
  const followLogin = ({ email }: { email?: string | null }) => showDemo(email === null)
  followLogin(useLogin.getState())
  useLogin.subscribe(followLogin) // before any page hears of it
  void wake() // visitors look at the demo in the meantime
}

/** Not for visitors: the demo does not need the backend. */
function WakingNote() {
  const waiting = useWaking((s) => s.waking), loggedIn = useLogin((s) => Boolean(s.email))
  return <div role="status">{waiting && loggedIn && <p className="waking">The server is waking up, because nobody was here for a while. This takes about a minute.</p>}</div>
}

/** Visitors get the demo as their home page. Everything else but the privacy page needs an account. */
function CurrentPage({ page }: { page: Page }) {
  const email = useLogin((s) => s.email)
  if (page === '/privacy') return <PrivacyPage />
  if (email === undefined) return <p className="page" role="status">One moment…</p>
  if (email === null) return page === '/' ? <DemoPage /> : <SignInPage />
  if (page === '/') return <HomePage />
  if (page === '/saved') return <SavedPage />
  if (page === '/estimate') return <EstimatePage />
  if (page === '/plan') return <PlanPage />
  return <DesignPage />
}

export default function App() {
  const page = useRoute((s) => s.page)
  useEffect(() => { if (!SHARED_CODE) document.title = TITLES[page] }, [page])
  return (
    <Suspense fallback={<p className="page" role="status">Opening the 3D view…</p>}>
      {SHARED_CODE ? <SharedApp code={SHARED_CODE} /> : <><NavBar /><WakingNote /><CurrentPage page={page} /></>}
    </Suspense>
  )
}
