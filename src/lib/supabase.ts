import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/database'
import { SUPABASE_KEY, SUPABASE_URL } from './config'
import { addLog } from './log'

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']
export type Role = Database['public']['Enums']['household_role']

/** Messaggio leggibile da un errore di Supabase o JS. */
export function errorText(e: unknown): string {
  addLog('errore', location.pathname, e && typeof e === 'object' && 'message' in e ? e.message : e)
  if (e && typeof e === 'object' && 'message' in e && typeof e.message === 'string') {
    if (/Failed to fetch|NetworkError/i.test(e.message)) return 'Connessione assente. Riprova tra poco.'
    return e.message
  }
  return 'Qualcosa non ha funzionato. Riprova.'
}
