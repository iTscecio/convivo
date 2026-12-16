import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, CalendarDays, ChevronRight, FileClock, House, ListChecks, Repeat, type LucideIcon } from 'lucide-react'
import { TopBar } from '../components/TopBar'
import { useHousehold, useProfile } from '../lib/household'
import { supabase } from '../lib/supabase'
import { euro, greeting, todayLabel } from '../lib/utils'
import { useMyChoresToday } from './turni/data'

type Summary = Record<string, number>

function useSummary(hid: string) {
  return useQuery({
    queryKey: ['summary', hid],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_dashboard_summary', { p_household_id: hid })
      if (error) throw error
      return (data ?? {}) as Summary
    },
  })
}

const tones = {
  ochre: { bg: '#40211A', fg: '#F7A48F' },
  olive: { bg: '#1F3366', fg: '#B9CDFA' },
  clay: { bg: '#3A3018', fg: '#F8D88F' },
  plum: { bg: '#2E2A55', fg: '#CFC6F5' },
  alert: { bg: '#4B2622', fg: '#FF9C8E' },
}

function Tile({ to, title, Icon, tone, value, label, alert, note }: {
  to: string; title: string; Icon: LucideIcon; tone: keyof typeof tones; value: number; label: string; alert?: string; note?: string
}) {
  const t = tones[tone]
  return (
    <Link to={to} className="flex aspect-square min-w-0 flex-col justify-between rounded-[18px] border border-line bg-card px-4 py-3.5 text-ink no-underline transition hover:-translate-y-0.5 hover:border-edge md:rounded-[20px] md:p-5">
      <div className="flex items-center gap-2">
        <Icon className="size-5 shrink-0 md:size-6" style={{ color: t.fg }} strokeWidth={1.8} aria-hidden />
        <h2 className="text-[13.5px] font-bold leading-tight text-soft md:text-[16px]">{title}</h2>
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-[44px] font-bold leading-none tabular-nums md:text-[56px]" style={{ color: t.fg }}>{value}</span>
        <span className="text-[12.5px] leading-snug text-mute md:text-[14px]">{label}</span>
      </div>
      <div className="flex min-h-[22px]">
        {alert && <span className="rounded-full px-2 py-0.5 text-[12px] font-bold md:text-[13px]" style={{ background: tones.alert.bg, color: tones.alert.fg }}>{alert}</span>}
        {!alert && note && <span className="rounded-full bg-amberbg px-2 py-0.5 text-[12px] font-bold text-amberink md:text-[13px]">{note}</span>}
      </div>
    </Link>
  )
}

const word = (n: number, one: string, many: string) => (n === 1 ? one : many)

export default function Home() {
  const { current, userId } = useHousehold()
  const mine = useMyChoresToday(current.household.id, current.household.timezone || 'Europe/Rome', userId).data
  const profile = useProfile().data
  const s = useSummary(current.household.id).data ?? {}
  const n = (k: string) => Number(s[k] ?? 0)

  return (
    <div className="min-h-dvh">
      <TopBar />
      <main className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 pb-14 pt-2 md:gap-7 md:px-8 md:pt-6">
        <div className="flex flex-col gap-0.5">
          <span className="text-[13px] text-mute md:text-[14px]">{todayLabel()}</span>
          <h1 className="text-[24px] font-bold md:text-[32px]">{greeting()}{profile?.first_name ? `, ${profile.first_name}` : ''}</h1>
          <span className="mt-1.5 inline-flex max-w-full items-center gap-1.5 self-start rounded-full border border-line bg-card px-2.5 py-1 text-[13px] font-semibold text-soft">
            <House className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{current.household.name}</span>
          </span>
        </div>

        <Link to="/dashboard" className="flex flex-col gap-3 rounded-[18px] border border-line bg-card p-4 text-ink no-underline transition hover:border-edge md:flex-row md:flex-wrap md:items-center md:gap-6 md:rounded-[20px] md:p-6">
          <div className="flex items-center gap-3 md:flex-[1_1_200px] md:gap-6">
            <span className="flex size-11 items-center justify-center rounded-[13px] bg-tint md:size-14 md:rounded-2xl">
              <BarChart3 className="size-6 text-tintink md:size-7" strokeWidth={1.8} aria-hidden />
            </span>
            <div className="flex grow flex-col">
              <h2 className="text-[17px] font-bold md:text-[22px]">Dashboard</h2>
              <span className="hidden text-[14px] text-soft md:block">Come va la casa questa settimana</span>
            </div>
            <ChevronRight className="size-5 text-mute md:hidden" aria-hidden />
          </div>
          <div className="grid grid-cols-3 gap-2 md:flex md:gap-8">
            {[
              [`${n('chores_week_done')}`, 'turni fatti'],
              [euro(n('bills_unpaid_amount')), 'da pagare'],
              [`${n('deadlines_7d')}`, 'scadenze in 7 giorni'],
            ].map(([v, l]) => (
              <div key={l} className="flex flex-col">
                <span className="text-[19px] font-bold tabular-nums md:text-[24px]">{v}</span>
                <span className="text-[12px] text-mute md:text-[13px]">{l}</span>
              </div>
            ))}
          </div>
          <ChevronRight className="hidden size-5 text-mute md:block" aria-hidden />
        </Link>

        <nav aria-label="Sezioni" className="grid grid-cols-2 gap-5 md:grid-cols-4 md:gap-6">
          <Tile to="/turni" title="Gestione turni" Icon={Repeat} tone="ochre"
            value={mine?.mine ?? 0} label={word(mine?.mine ?? 0, 'tuo turno da fare oggi', 'tuoi turni da fare oggi')}
            note={mine?.free ? `${mine.free} da prendere` : undefined} />
          <Tile to="/calendario" title="Calendario condiviso" Icon={CalendarDays} tone="olive"
            value={n('appointments_upcoming')} label={word(n('appointments_upcoming'), 'appuntamento in settimana', 'appuntamenti in settimana')} />
          <Tile to="/scadenze" title="Scadenze & Documenti" Icon={FileClock} tone="clay"
            value={n('deadlines_7d')} label={word(n('deadlines_7d'), 'scadenza in 7 giorni', 'scadenze in 7 giorni')}
            alert={n('bills_overdue') ? `${n('bills_overdue')} scadut${n('bills_overdue') === 1 ? 'a' : 'e'}` : undefined} />
          <Tile to="/attivita" title="Attività & Promemoria" Icon={ListChecks} tone="plum"
            value={n('shopping_items_open')} label={word(n('shopping_items_open'), 'prodotto da comprare', 'prodotti da comprare')} />
        </nav>
      </main>
    </div>
  )
}
