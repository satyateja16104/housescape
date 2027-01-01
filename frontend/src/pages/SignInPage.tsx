import { canLogIn, logIn } from '../lib/login'
import { PageLink } from '../ui/PageLink'

/** Shown in place of a page that needs an account. Google sends the user back to that page. */
export function SignInPage() {
  return (
    <main className="page sign-in">
      <h1>Sign in to continue</h1>
      {canLogIn ? <>
        <p>Your 3D designs are kept in your account, so you need one to generate, save or price them.</p>
        <button className="accept" onClick={() => void logIn()}>Continue with Google</button>
      </> : <p>Sign-in is not set up on this copy of Housescape. SUPABASE_SETUP.md says how to do it.</p>}
      <PageLink to="/">Back to the sample home</PageLink>
    </main>
  )
}
