import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ErrorNote, PageHeader, Spinner } from '../../components/ui'
import { useHousehold } from '../../lib/household'
import { errorText, supabase } from '../../lib/supabase'
import { addDays, parseDay, toRecurrence, type Chore, type Occ, type Person } from './model'
import { db, dayIn, newBadges, turnsOf, useChores, useSwaps, useFreeOccurrences, useLiveChores, useOccurrences, usePeople, useStats, useStreaks } from './data'
import { Celebration, ChoreForm, ExtractButton, ExtractSheet, SwapBanner, SwapSheet, FaccendeView, FreeAllView, OccSheet, OggiView, StatsView, TurniTabs, type ChoreDraft, type Tab } from './views'

const TABS: Tab[] = ['oggi', 'faccende', 'statistiche']

/** Messaggi brevi per gli errori più comuni. */
function niceError(e: unknown): string {
  const msg = e && typeof e === 'object' && 'message' in e ? String(e.message) : ''
  if (/amministratore può dare/.test(msg)) return 'Solo un amministratore può dare un turno a un’altra persona.'
  if (/creata o un amministratore/.test(msg)) return 'Può eliminarla solo chi l’ha creata o un amministratore.'
  if (/fatto non si sposta/.test(msg)) return 'Un turno fatto non si sposta.'
  if (/deve ancora venire/.test(msg)) return 'Scegli oggi o un giorno che deve ancora venire.'
  if (/almeno una persona/.test(msg)) return 'Scegli almeno una persona per il giro.'
  if (/già una richiesta/.test(msg)) return 'C’è già una richiesta aperta per questo turno.'
  if (/non vale più|non si può più scambiare|non è valido/.test(msg)) return 'Uno dei turni è cambiato o è già passato: lo scambio non vale più.'
  return errorText(e)
}

function startsAt(day: string): string {
  const d = parseDay(day)
  d.setHours(9, 0, 0, 0)
  return d.toISOString()
}

/** Lunedì della settimana e primo del mese, per le statistiche. */
function periodRange(today: string, p: 'week' | 'month'): [string, string] {
  if (p === 'month') return [`${today.slice(0, 8)}01`, today]
  const d = parseDay(today)
  const w = d.getDay() === 0 ? 7 : d.getDay()
  return [addDays(today, 1 - w), today]
}

export default function Turni({ view = 'main' }: { view?: 'main' | 'free' }) {
  const { current, isAdmin, userId } = useHousehold()
  const h = current.household
  const hid = h.id
  const tz = h.timezone || 'Europe/Rome'
  const today = dayIn(tz)
  const showPoints = (h.settings as Record<string, unknown> | null)?.gamification_enabled === true
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.includes(params.get('scheda') as Tab) ? params.get('scheda') : 'oggi') as Tab
  const editId = params.get('modifica')

  const [onlyMine, setOnlyMine] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [period, setPeriod] = useState<'week' | 'month'>('week')
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)
  const [highlight, setHighlight] = useState<string | null>(null)
  const [extracting, setExtracting] = useState(false)
  const [party, setParty] = useState<string[] | null>(null)
  const [swapId, setSwapId] = useState<string | null>(null)
  const navigate = useNavigate()

  const peopleQ = usePeople(hid)
  const people: Person[] | undefined = peopleQ.data
  const occQ = useOccurrences(hid, tz, today, people)
  const choresQ = useChores(hid, tz, people)
  const [from, to] = periodRange(today, period)
  const statsQ = useStats(hid, from, to, tab === 'statistiche' ? people : undefined)
  const freeQ = useFreeOccurrences(hid, tz, today, view === 'free' ? people : undefined)
  useLiveChores(hid)
  const streaksQ = useStreaks(hid)
  const swapsQ = useSwaps(hid, tz, userId, people)
  const myBadges = streaksQ.data?.find((x) => x.userId === userId)?.badges
  const badgeKey = myBadges?.join(',')
  useEffect(() => {
    if (!myBadges) return
    const fresh = newBadges(hid, userId, myBadges)
    if (fresh.length) setParty(fresh)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [badgeKey, hid, userId])

  const go = (p: Record<string, string | null>) => {
    const n = new URLSearchParams(params)
    for (const [k, v] of Object.entries(p)) { if (v === null) n.delete(k); else n.set(k, v) }
    setParams(n, { replace: true })
  }
  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['chore_occ', hid] }),
    qc.invalidateQueries({ queryKey: ['chore_free', hid] }),
    qc.invalidateQueries({ queryKey: ['chores', hid] }),
    qc.invalidateQueries({ queryKey: ['chore_stats', hid] }),
    qc.invalidateQueries({ queryKey: ['chore_streaks', hid] }),
    qc.invalidateQueries({ queryKey: ['chore_swaps', hid] }),
    qc.invalidateQueries({ queryKey: ['summary', hid] }),
    qc.invalidateQueries({ queryKey: ['my_chores', hid] }),
  ])
  const run = async <T,>(f: () => PromiseLike<{ error: unknown; data?: T }>) => {
    setErr('')
    const { error, data } = await f()
    if (error) setErr(niceError(error))
    await refresh()
    return error ? null : { data }
  }

  // --- azioni sui turni ---
  const done = (o: Occ) => run(() => supabase.from('chore_occurrences').update({ status: o.status === 'done' ? 'todo' : 'done' }).eq('id', o.id))
  const take = (o: Occ) => run(() => supabase.from('chore_occurrences').update({ assignee_id: userId }).eq('id', o.id))
  const assign = (o: Occ, p: Person | null) => run(() => supabase.from('chore_occurrences').update({ assignee_id: p?.id ?? null }).eq('id', o.id))
  const move = (o: Occ, day: string) => run(() => supabase.rpc('move_chore_occurrence', { p_id: o.id, p_day: day }))
  const findNext = async (c: Chore): Promise<Occ | null> => {
    const [y, m, d] = today.split('-').map(Number)
    const { data, error } = await supabase.from('chore_occurrences')
      .select('id, chore_id, scheduled_at, status, assignee_id, is_manual_assignment, missed_at')
      .eq('chore_id', c.id).in('status', ['todo', 'reassigned'])
      .gte('scheduled_at', new Date(y, m - 1, d).toISOString())
      .order('scheduled_at').limit(1).maybeSingle()
    if (error) { setErr(niceError(error)); return null }
    if (!data) return null
    return {
      id: data.id, choreId: c.id, name: c.name, emoji: c.emoji, day: dayIn(tz, data.scheduled_at), status: 'todo',
      assignee: people?.find((p) => p.id === data.assignee_id) ?? null, locked: data.is_manual_assignment,
      points: c.points, wasMissed: !!data.missed_at,
    }
  }

  // --- faccende ---
  const save = async (d: ChoreDraft) => {
    setSaving(true)
    const ok = await run(() => supabase.rpc('save_chore', {
      p_household_id: hid,
      p_chore_id: d.id ?? (null as unknown as string),
      p_name: d.name,
      p_icon: d.emoji,
      p_starts_at: startsAt(d.startDay),
      p_recurrence: toRecurrence(d.repeat) as never,
      p_assign_mode: d.mode,
      p_rotation_period: d.period,
      p_rotation_mode: d.order,
      p_points: d.points,
      p_people: d.mode === 'free' ? [] : d.people.map((p) => p.id),
    }))
    setSaving(false)
    if (ok) {
      if (typeof ok.data === 'string') setHighlight(ok.data)
      go({ modifica: null, scheda: 'faccende' })
    }
  }
  const remove = async (c: Chore) => {
    if (!window.confirm(`Vuoi eliminare ${c.name}? I turni già fatti restano nelle statistiche.`)) return
    const ok = await run(() => supabase.rpc('archive_chore', { p_chore_id: c.id }))
    if (ok) go({ modifica: null, scheda: 'faccende' })
  }

  const sheet = (list: Occ[] | undefined) => {
    const openOcc = list?.find((o) => o.id === openId)
    const shown = openOcc && openOcc.status === 'todo' && openOcc.day < today ? { ...openOcc, status: 'missed' as const } : openOcc
    if (!shown || !people) return null
    return (
      <OccSheet o={shown} today={today} me={userId} isAdmin={isAdmin} people={people}
        onClose={() => setOpenId(null)}
        onDone={async (o) => { setOpenId(null); await done(o) }}
        onTake={async (o) => { setOpenId(null); await take(o) }}
        onAssign={async (o, p) => { setOpenId(null); await assign(o, p) }}
        onMove={async (o, d) => { setOpenId(null); await move(o, d) }}
        onSwap={(o) => { setOpenId(null); setSwapId(o.id) }} />
    )
  }

  if (view === 'free') {
    return (
      <div className="min-h-dvh">
        <PageHeader title="Da prendere" back="/turni" />
        <main className="mx-auto flex w-full max-w-[640px] flex-col gap-4 px-4 py-4 pb-14">
          <ErrorNote>{err || (freeQ.error ? errorText(freeQ.error) : '')}</ErrorNote>
          {freeQ.isLoading || !freeQ.data ? <Spinner /> : (
            <FreeAllView occs={freeQ.data} today={today} me={userId} showPoints={showPoints}
              onOpen={(o) => setOpenId(o.id)} onTake={take} />
          )}
        </main>
        {sheet(freeQ.data)}
      </div>
    )
  }

  const loading = peopleQ.isLoading || occQ.isLoading || choresQ.isLoading
  const loadErr = peopleQ.error || occQ.error || choresQ.error

  // --- modulo faccenda ---
  if (editId && people) {
    const editing = editId === 'nuova' ? undefined : choresQ.data?.find((c) => c.id === editId)
    if (editId !== 'nuova' && !editing && choresQ.isLoading) return <Spinner />
    return (
      <div className="min-h-dvh">
        <PageHeader title={editing ? editing.name : 'Nuova faccenda'} back="/turni?scheda=faccende" />
        <main className="mx-auto w-full max-w-[640px] px-4 py-4 pb-14">
          <ChoreForm key={editing?.id ?? 'nuova'} initial={editing} people={people} me={userId} today={today} saving={saving}
            error={<ErrorNote>{err}</ErrorNote>} onSave={save} onCancel={() => go({ modifica: null })}
            onDelete={editing ? () => remove(editing) : undefined} />
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-dvh">
      <PageHeader title="Gestione turni" />
      <main className="mx-auto flex w-full max-w-[640px] flex-col gap-4 px-4 py-4 pb-14">
        <TurniTabs tab={tab} setTab={(t) => go({ scheda: t === 'oggi' ? null : t })} />
        <ErrorNote>{err || (loadErr ? errorText(loadErr) : '')}</ErrorNote>
        {loading ? <Spinner /> : (
          <>
            {tab === 'oggi' && (<>
              <SwapBanner swaps={swapsQ.data ?? []} today={today}
                onAnswer={(sw, ok) => run(() => db.rpc('respond_swap', { p_swap: sw.id, p_accept: ok }))}
                onCancel={(sw) => run(() => db.rpc('cancel_swap', { p_swap: sw.id }))} />
              <OggiView occs={occQ.data ?? []} today={today} me={userId} isAdmin={isAdmin} showPoints={showPoints}
                extra={isAdmin ? <ExtractButton onClick={() => setExtracting(true)} /> : undefined}
                onlyMine={onlyMine} setOnlyMine={setOnlyMine}
                onOpen={(o) => setOpenId(o.id)} onDone={done} onTake={take} onShowAll={() => navigate('/turni/da-prendere')} />
            </>
            )}
            {tab === 'faccende' && (
              <FaccendeView chores={choresQ.data ?? []} showPoints={showPoints} highlight={highlight}
                onNew={() => go({ modifica: 'nuova' })} onOpen={(c) => go({ modifica: c.id })} />
            )}
            {tab === 'statistiche' && (statsQ.isLoading ? <Spinner /> : (
              <StatsView period={period} setPeriod={setPeriod} stats={statsQ.data?.stats ?? []}
                neglected={statsQ.data?.neglected ?? []} me={userId} showPoints={showPoints}
                streaks={(streaksQ.data ?? []).flatMap((x) => {
                  const person = people?.find((p) => p.id === x.userId)
                  return person ? [{ person, current: x.current, best: x.best, badges: x.badges }] : []
                })} />
            ))}
          </>
        )}
      </main>
      {sheet(occQ.data)}
      {extracting && people && (
        <ExtractSheet chores={choresQ.data ?? []} people={people} me={userId} today={today}
          onFindNext={findNext}
          onAssign={async (o, p) => !!(await run(() => supabase.from('chore_occurrences').update({ assignee_id: p.id }).eq('id', o.id)))}
          onClose={() => setExtracting(false)} />
      )}
      {swapId && people && (() => {
        const o = occQ.data?.find((x) => x.id === swapId)
        return o ? (
          <SwapSheet o={o} people={people} me={userId} today={today}
            loadTurns={(p) => turnsOf(hid, tz, today, p.id).catch(() => [])}
            onSend={async (to, t) => !!(await run(() => db.rpc('propose_swap', { p_from_occ: o.id, p_to_user: to.id, p_to_occ: t?.id ?? null })))}
            onClose={() => setSwapId(null)} />
        ) : null
      })()}
      {party && <Celebration badges={party} onClose={() => setParty(null)} />}
    </div>
  )
}
