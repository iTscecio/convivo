import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { namesFromMetadata } from './utils'

type AuthState = { session: Session | null; loading: boolean }
const AuthContext = createContext<AuthState>({ session: null, loading: true })

/** Alla prima entrata copia nome e cognome dall'account Google nel profilo. */
async function fillNamesFromGoogle(session: Session) {
  const { data } = await supabase.from('profiles').select('first_name, last_name').eq('id', session.user.id).maybeSingle()
  if (!data || data.first_name || data.last_name) return
  const { first, last } = namesFromMetadata(session.user.user_metadata)
  if (first || last) await supabase.from('profiles').update({ first_name: first.slice(0, 80), last_name: last.slice(0, 80) }).eq('id', session.user.id)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: true })
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setState({ session: data.session, loading: false }))
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setState({ session, loading: false })
      if (event === 'SIGNED_IN' && session) setTimeout(() => void fillNamesFromGoogle(session), 0)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)

export function signInWithGoogle(next: string) {
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}${next}`, queryParams: { prompt: 'select_account' } },
  })
}
