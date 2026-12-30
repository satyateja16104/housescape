import type { ReactNode } from 'react'
import { canLogIn, logIn, logOut, useLogin } from '../lib/login'

/** In the header: log in, or who is logged in. */
export function Login() {
  const email = useLogin((s) => s.email)
  if (!canLogIn) return null
  return email
    ? <button onClick={() => void logOut()} title={`Logged in as ${email}`}>Log out</button>
    : <button onClick={() => void logIn()}>Log in with Google</button>
}

/** Shows its content to users who are logged in, and a login button to others. */
export function NeedsLogin({ children }: { children: ReactNode }) {
  const email = useLogin((s) => s.email)
  if (email) return children
  if (!canLogIn) return <p className="note">Login is not set up, so the AI cannot be used. You can still edit the rooms yourself.</p>
  return <button type="button" className="primary" onClick={() => void logIn()}>Log in with Google to use the AI</button>
}
