import { createContext, useContext, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, type Role, type Tables } from './supabase'
import { useAuth } from './auth'

export type Membership = { role: Role; color: string; isMinor: boolean; household: Tables<'households'> }
export type Profile = Tables<'profiles'>

export function useProfile() {
  const { session } = useAuth()
  const uid = session?.user.id
  return useQuery({
    queryKey: ['profile', uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', uid!).single()
      if (error) throw error
      return data
    },
  })
}

export function useMemberships() {
  const { session } = useAuth()
  const uid = session?.user.id
  return useQuery({
    queryKey: ['memberships', uid],
    enabled: !!uid,
    queryFn: async (): Promise<Membership[]> => {
      const { data, error } = await supabase
        .from('household_members')
        .select('role, color, is_minor, household:households(*)')
        .eq('user_id', uid!)
        .order('joined_at')
      if (error) throw error
      return (data ?? []).filter((m) => m.household).map((m) => ({ role: m.role, color: m.color, isMinor: m.is_minor, household: m.household! }))
    },
  })
}

type Ctx = { current: Membership; all: Membership[]; isAdmin: boolean; isMinor: boolean; userId: string }
const HouseholdContext = createContext<Ctx | null>(null)

export function HouseholdProvider({ value, children }: { value: Ctx; children: ReactNode }) {
  return <HouseholdContext.Provider value={value}>{children}</HouseholdContext.Provider>
}

export function useHousehold(): Ctx {
  const v = useContext(HouseholdContext)
  if (!v) throw new Error('useHousehold fuori da HouseholdProvider')
  return v
}

/** Sceglie la casa attiva: l'ultima usata, altrimenti la prima. */
export function pickCurrent(all: Membership[], lastId: string | null | undefined): Membership | undefined {
  return all.find((m) => m.household.id === lastId) ?? all[0]
}

export function useSwitchHousehold() {
  const qc = useQueryClient()
  const { session } = useAuth()
  return useMutation({
    mutationFn: async (householdId: string) => {
      const { error } = await supabase.from('profiles').update({ last_household_id: householdId }).eq('id', session!.user.id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries(),
  })
}

export async function setMyColor(householdId: string, userId: string, color: string) {
  const { error } = await supabase.from('household_members').update({ color }).eq('household_id', householdId).eq('user_id', userId)
  if (error) throw error
}
