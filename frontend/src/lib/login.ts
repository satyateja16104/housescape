import { createClient } from '@supabase/supabase-js'
import { create } from 'zustand'

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = import.meta.env

/** Only used to log in. All data goes through our own backend. */
const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null
export const canLogIn = supabase !== null

/** The email of the user who is logged in, null for nobody, undefined while that is not known yet. */
export const useLogin = create<{ email: string | null | undefined }>()(() => ({ email: canLogIn ? undefined : null }))
supabase?.auth.onAuthStateChange((_, session) => useLogin.setState({ email: session?.user.email ?? null }))

/** Leaves the page for Google and comes back to the same one. The design is kept in the browser. */
export async function logIn() {
  await supabase?.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + window.location.pathname } })
}
export async function logOut() {
  await supabase?.auth.signOut({ scope: 'local' }) // other browsers stay logged in
}

/** What the backend checks to know who is asking. Renewed by itself when it is about to end. */
export async function loginToken(): Promise<string | null> {
  const session = await supabase?.auth.getSession()
  return session?.data.session?.access_token ?? null
}
