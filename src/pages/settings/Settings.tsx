import { NavLink, Outlet, useLocation } from 'react-router'
import { Bell, ChevronRight, House, LogOut, ScrollText, Smartphone, Sparkles, Star, User, Users, type LucideIcon } from 'lucide-react'
import { PageHeader } from '../../components/ui'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { APP_VERSION } from '../../lib/config'
import { useHousehold } from '../../lib/household'

export const SECTIONS: { to: string; label: string; Icon: LucideIcon; group: 'Casa' | 'App' | 'Account' }[] = [
  { to: 'profilo', label: 'Profilo', Icon: User, group: 'Account' },
  { to: 'casa', label: 'Nome e fuso orario', Icon: House, group: 'Casa' },
  { to: 'membri', label: 'Membri e inviti', Icon: Users, group: 'Casa' },
  { to: 'punti', label: 'Punti nei turni', Icon: Star, group: 'Casa' },
  { to: 'notifiche', label: 'Notifiche', Icon: Bell, group: 'App' },
  { to: 'installa', label: 'Installa sul telefono', Icon: Smartphone, group: 'App' },
  { to: 'novita', label: 'Novità', Icon: Sparkles, group: 'App' },
  { to: 'log', label: 'Log', Icon: ScrollText, group: 'App' },
]

export const signOut = () => supabase.auth.signOut()

/** Elenco delle voci (telefono) */
export function SettingsList() {
  const { current } = useHousehold()
  const row = 'flex min-h-12 items-center gap-3 px-3.5 text-ink no-underline'
  return (
    <div className="flex flex-col gap-3.5 md:hidden">
      {(['Casa', 'App', 'Account'] as const).map((g) => (
        <section key={g} className="flex flex-col gap-1.5">
          <h2 className="pl-1 text-[13px] font-bold text-mute">{g}</h2>
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
            {SECTIONS.filter((s) => s.group === g).map(({ to, label, Icon }) => (
              <NavLink key={to} to={`/impostazioni/${to}`} className={row}>
                <Icon className="size-5 text-tintink" strokeWidth={1.8} aria-hidden />
                <span className="grow text-[15px] font-medium">{label}</span>
                {to === 'casa' && <span className="text-[13px] text-mute">{current.household.name}</span>}
                <ChevronRight className="size-4 text-mute" aria-hidden />
              </NavLink>
            ))}
            {g === 'Account' && (
              <button type="button" onClick={signOut} className={cn(row, 'w-full cursor-pointer bg-transparent text-danger')}>
                <LogOut className="size-5" strokeWidth={1.8} aria-hidden />
                <span className="text-[15px] font-medium">Esci</span>
              </button>
            )}
          </div>
        </section>
      ))}
      <p className="text-center text-[12px] text-mute">Convivo {APP_VERSION}</p>
    </div>
  )
}

export default function SettingsLayout() {
  const { pathname } = useLocation()
  const atIndex = /\/impostazioni\/?$/.test(pathname)
  const section = SECTIONS.find((s) => pathname.endsWith(`/${s.to}`))
  return (
    <div className="min-h-dvh">
      <PageHeader title={atIndex || !section ? 'Impostazioni' : section.label} back={atIndex ? '/' : '/impostazioni'} />
      <div className="mx-auto flex w-full max-w-[1040px] gap-8 px-4 py-4 md:px-8 md:py-8">
        <nav aria-label="Impostazioni" className="hidden w-[240px] shrink-0 flex-col gap-1 md:flex">
          {SECTIONS.map(({ to, label, Icon }) => (
            <NavLink key={to} to={`/impostazioni/${to}`}
              className={({ isActive }) => cn('flex h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] font-medium text-ink no-underline hover:bg-card', isActive && 'bg-tint font-bold text-tintink hover:bg-tint')}>
              <Icon className="size-5" strokeWidth={1.8} aria-hidden />{label}
            </NavLink>
          ))}
          <button type="button" onClick={signOut} className="flex h-11 cursor-pointer items-center gap-3 rounded-[10px] bg-transparent px-3 text-[15px] font-medium text-danger hover:bg-card">
            <LogOut className="size-5" strokeWidth={1.8} aria-hidden />Esci
          </button>
          <p className="px-3 pt-4 text-[12px] text-mute">Convivo {APP_VERSION}</p>
        </nav>
        <main className="min-w-0 grow">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
