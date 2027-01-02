import { canLogIn, logIn } from '../lib/login'
import { PageLink } from '../ui/PageLink'

/** Shown in place of a page that needs an account. Google sends the user back to that page. */
export function SignInPage() {
  return (
    <main className="page sign-in">
      <h1>Sign in to continue</h1>
      {canLogIn ? <>
        <p>Your 3D designs are kept in your account, so you need one to generate, save or price them.</p>
        <p className="note">Google gives us your name, email address and profile picture, only to sign you in. The AI is for people of 18 and older, and not for the EEA, Switzerland or the UK. <PageLink to="/privacy">Read more about privacy</PageLink></p>
        <button className="accept" onClick={() => void logIn()}>Continue with Google</button>
      </> : <p>Sign-in is not set up on this copy of Housescape. SUPABASE_SETUP.md says how to do it.</p>}
      <PageLink to="/">Back to the sample home</PageLink>
    </main>
  )
}
