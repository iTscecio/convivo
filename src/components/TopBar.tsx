import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Bell, Search, Settings } from 'lucide-react'
import { Logo } from './Logo'
import { Avatar } from './ui'
import { useHousehold, useProfile } from '../lib/household'
import { supabase } from '../lib/supabase'
import { fullName, initials } from '../lib/utils'

export function useUnreadCount(householdId: string, userId: string) {
  return useQuery({
    queryKey: ['unread', householdId, userId],
    queryFn: async () => {
      const { count, error } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('household_id', householdId)
        .eq('user_id', userId)
        .is('read_at', null)
      if (error) throw error
      return count ?? 0
    },
    refetchInterval: 60_000,
  })
}

const iconBtn = 'relative flex size-11 items-center justify-center rounded-xl text-ink hover:bg-card md:border md:border-line md:bg-card md:hover:bg-cardhover'

export function TopBar() {
  const { current, userId } = useHousehold()
  const profile = useProfile().data
  const unread = useUnreadCount(current.household.id, userId).data ?? 0
  const name = fullName(profile?.first_name, profile?.last_name, profile?.email)
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-bg/95 backdrop-blur">
      <div className="flex h-[60px] items-center gap-1 pl-4 pr-2 md:h-[76px] md:gap-3 md:px-8">
        <Link to="/" className="mr-2 flex min-w-0 items-center gap-2.5 text-ink no-underline">
          <Logo size={34} />
          <span className="flex min-w-0 flex-col">
            <span className="text-[17px] font-bold leading-tight">Convivo</span>
            <span className="truncate text-[12px] text-mute">{current.household.name}</span>
          </span>
        </Link>
        <div className="grow" />
        <Link to="/cerca" className="hidden h-[42px] w-[360px] items-center gap-2.5 rounded-[10px] border border-line bg-field px-3.5 text-[14px] text-mute no-underline md:flex">
          <Search className="size-4" aria-hidden /> Cerca in tutta la casa…
        </Link>
        <Link to="/cerca" aria-label="Cerca" className={`${iconBtn} md:hidden`}>
          <Search className="size-5" aria-hidden />
        </Link>
        <Link to="/notifiche" aria-label={unread ? `Notifiche, ${unread} non lette` : 'Notifiche'} className={iconBtn}>
          <Bell className="size-5" aria-hidden />
          {unread > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-danger" />}
        </Link>
        <Link to="/impostazioni" aria-label="Impostazioni" className={iconBtn}>
          <Settings className="size-5" aria-hidden />
        </Link>
        <Link to="/impostazioni/profilo" aria-label={`Profilo di ${name}`} className="ml-1 rounded-full">
          <Avatar text={initials(profile?.first_name, profile?.last_name, profile?.email)} color={current.color} size={36} label={name} />
        </Link>
      </div>
    </header>
  )
}
