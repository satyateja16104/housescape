import { forgetDrafts } from '../lib/draft'
import { forgetJobs } from '../lib/jobs'
import { canLogIn, logIn, logOut, useLogin } from '../lib/login'
import { usePlanDraft } from '../lib/planDraft'
import { go, useRoute } from '../lib/route'
import { forgetOwnHome, showsOwnHome, useStore } from '../store'
import { PageLink } from './PageLink'

function Account() {
  const email = useLogin((s) => s.email), home = useRoute((s) => s.page === '/')
  const leave = () => {
    const { project, design, past } = useStore.getState(), unsaved = project ? past.length > 0 : design.items.length > 0
    if (showsOwnHome() && unsaved && !window.confirm('Changes to your home that you have not saved are lost when you sign out. Sign out?')) return
    forgetOwnHome()
    forgetDrafts()
    forgetJobs()
    usePlanDraft.getState().clear()
    void logOut()
    go('/')
  }
  if (email) return <button onClick={leave} title={`Signed in as ${email}`}>Sign out</button>
  // the other pages show their own button to people who are not signed in
  return email === null && canLogIn && home && <button onClick={() => void logIn()}>Sign in with Google</button>
}

export function NavBar() {
  const loggedIn = useLogin((s) => Boolean(s.email))
  return (
    <header className="navbar">
      <PageLink to="/" className="brand">Housescape</PageLink>
      {loggedIn && <nav aria-label="Main">
        <PageLink to="/">Home</PageLink>
        <PageLink to="/saved">Saved</PageLink>
        <PageLink to="/estimate">Estimate</PageLink>
      </nav>}
      <div className="account"><PageLink to="/privacy">Privacy</PageLink><Account /></div>
    </header>
  )
}
