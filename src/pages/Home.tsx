import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, CalendarDays, ChevronRight, FileClock, ListChecks, Repeat, type LucideIcon } from 'lucide-react'
import { TopBar } from '../components/TopBar'
import { useHousehold, useProfile } from '../lib/household'
import { supabase } from '../lib/supabase'
import { euro, greeting, todayLabel } from '../lib/utils'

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
  ochre: { bg: '#3B3217', fg: '#EDCB74' },
  olive: { bg: '#2B341A', fg: '#BFD077' },
  clay: { bg: '#47281D', fg: '#F0A98C' },
  plum: { bg: '#39243A', fg: '#DDA6D0' },
  alert: { bg: '#4B2622', fg: '#FF9C8E' },
}

function Tile({ to, title, Icon, tone, badge, badgeTone, line }: {
  to: string; title: string; Icon: LucideIcon; tone: keyof typeof tones; badge?: string; badgeTone?: keyof typeof tones; line: string
}) {
  const t = tones[tone]
  const b = tones[badgeTone ?? tone]
  return (
    <Link to={to} className="flex aspect-square min-w-0 flex-col justify-between rounded-[18px] border border-line bg-card p-3.5 text-ink no-underline transition hover:-translate-y-0.5 hover:border-edge md:rounded-[20px] md:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="flex size-11 items-center justify-center rounded-[13px] md:size-14 md:rounded-2xl" style={{ background: t.bg }}>
          <Icon className="size-6 md:size-7" style={{ color: t.fg }} strokeWidth={1.8} aria-hidden />
        </span>
        {badge && <span className="rounded-full px-2 py-0.5 text-[12px] font-bold md:px-2.5 md:py-1 md:text-[13px]" style={{ background: b.bg, color: b.fg }}>{badge}</span>}
      </div>
      <div className="flex flex-col gap-1">
        <h2 className="text-[16px] font-bold leading-tight md:text-[20px]">{title}</h2>
        <span className="text-[12.5px] leading-snug text-soft md:text-[14px]">{line}</span>
      </div>
    </Link>
  )
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export default function Home() {
  const { current } = useHousehold()
  const profile = useProfile().data
  const s = useSummary(current.household.id).data ?? {}
  const n = (k: string) => Number(s[k] ?? 0)

  return (
    <div className="min-h-dvh">
      <TopBar />
      <main className="mx-auto flex w-full max-w-[1040px] flex-col gap-4 px-4 pb-14 pt-5 md:gap-7 md:px-8 md:pt-10">
        <div className="flex flex-col gap-0.5">
          <span className="text-[13px] text-mute md:text-[14px]">{todayLabel()}</span>
          <h1 className="text-[24px] font-bold md:text-[32px]">{greeting()}{profile?.first_name ? `, ${profile.first_name}` : ''}</h1>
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

        <nav aria-label="Sezioni" className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
          <Tile to="/turni" title="Gestione turni" Icon={Repeat} tone="ochre"
            badge={n('chores_today_open') ? `${n('chores_today_open')} oggi` : undefined}
            line={n('chores_today_open') ? plural(n('chores_today_open'), 'turno da fare oggi', 'turni da fare oggi') : 'Nessun turno per oggi'} />
          <Tile to="/calendario" title="Calendario condiviso" Icon={CalendarDays} tone="olive"
            badge={n('appointments_upcoming') ? `${n('appointments_upcoming')}` : undefined}
            line={n('appointments_upcoming') ? plural(n('appointments_upcoming'), 'appuntamento in settimana', 'appuntamenti in settimana') : 'Settimana libera'} />
          <Tile to="/scadenze" title="Scadenze & Documenti" Icon={FileClock} tone="clay"
            badge={n('bills_overdue') ? `${n('bills_overdue')} scadut${n('bills_overdue') === 1 ? 'a' : 'e'}` : n('deadlines_7d') ? `${n('deadlines_7d')}` : undefined}
            badgeTone={n('bills_overdue') ? 'alert' : 'clay'}
            line={n('deadlines_7d') ? plural(n('deadlines_7d'), 'scadenza nei prossimi 7 giorni', 'scadenze nei prossimi 7 giorni') : 'Nessuna scadenza vicina'} />
          <Tile to="/attivita" title="Attività & Promemoria" Icon={ListChecks} tone="plum"
            badge={n('shopping_items_open') ? `${n('shopping_items_open')}` : undefined}
            line={n('shopping_items_open') ? `Lista della spesa: ${plural(n('shopping_items_open'), 'prodotto', 'prodotti')}` : 'Lista della spesa vuota'} />
        </nav>
      </main>
    </div>
  )
}
