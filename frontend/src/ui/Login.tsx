import type { ReactNode } from 'react'
import { forgetJobs } from '../lib/jobs'
import { canLogIn, logIn, logOut, useLogin } from '../lib/login'
import { useStore } from '../store'

/** In the header: log in, or who is logged in. */
export function Login() {
  const email = useLogin((s) => s.email)
  if (!canLogIn) return null
  const leave = () => { useStore.getState().set({ project: null }); forgetJobs(); void logOut() } // the next user has other projects
  return email
    ? <button onClick={leave} title={`Logged in as ${email}`}>Log out</button>
    : <button onClick={() => void logIn()}>Log in with Google</button>
}

/** Shows its content to users who are logged in, and a login button to others. */
export function NeedsLogin({ to, children }: { to: string; children: ReactNode }) {
  const email = useLogin((s) => s.email)
  if (email) return children
  if (!canLogIn) return <p className="note">Login is not set up, so you cannot {to}. You can still edit the rooms yourself.</p>
  return <button type="button" className="primary" onClick={() => void logIn()}>Log in with Google to {to}</button>
}
