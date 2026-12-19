// Schermate della sezione Turni: ricevono i dati già pronti e avvisano con le callback.
// Le usa sia la pagina vera (con Supabase) sia l'anteprima (con dati finti).
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { ArrowLeftRight, CalendarClock, Check, ChevronLeft, ChevronRight, Dices, GripVertical, Hand, Lock, Plus, Trophy, X } from 'lucide-react'
import { Avatar, Button, Spinner, textOn } from '../../components/ui'
import { cn } from '../../lib/utils'
import { buzz, confetti, reducedMotion, replay } from '../../lib/motion'
import { useScrollLock } from '../../lib/scrollLock'
import { Portal } from '../../components/Portal'
import { ChoreIcon, DEFAULT_ICON, ICON_GROUPS, iconKey } from './icons'
import type { Swap, SwapTurn } from './data'
import {
  addDays, BADGES, dayTitle, freeByDay, groupForToday, modeLabel, rankStats, repeatLabel, shortDay, WEEKDAYS_SHORT,
  type AssignMode, type Chore, type NeglectedChore, type Occ, type Person, type PersonStats,
  type RotationOrder, type RotationPeriod,
} from './model'

export type Tab = 'oggi' | 'faccende' | 'statistiche'

// ---------------------------------------------------------------------
// Pezzi comuni
// ---------------------------------------------------------------------

export function Segmented<T extends string>({ value, options, onChange, label, className }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string; className?: string
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex gap-1 rounded-xl border border-line bg-field p-[3px]', className)}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={cn('h-10 flex-1 cursor-pointer rounded-[10px] border px-2 text-[14px] font-semibold',
            value === o.value ? 'border-pri bg-tint text-tintink' : 'border-transparent bg-transparent text-mute')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Mini({ p }: { p: Person }) {
  return <Avatar text={p.initials} color={p.color} size={22} label={p.name} />
}

function SectionTitle({ children, tone, count }: { children: ReactNode; tone?: 'accent' | 'amber'; count?: number }) {
  return (
    <h2 className={cn('flex items-center gap-2 pl-1 text-[14px] font-bold',
      tone === 'accent' ? 'text-accentink' : tone === 'amber' ? 'text-amberink' : 'text-soft')}>
      {children}
      {count !== undefined && <span className="text-mute">· {count}</span>}
    </h2>
  )
}

function Points({ n }: { n: number }) {
  if (!n) return null
  return <span className="shrink-0 whitespace-nowrap rounded-full bg-amberbg px-2 py-0.5 text-[12px] font-bold text-amberink">{n} pt</span>
}

// ---------------------------------------------------------------------
// Scheda Oggi
// ---------------------------------------------------------------------

function OccCard({ o, today, me, isAdmin = false, showPoints, onOpen, onDone, onTake, index = 0 }: {
  o: Occ; today: string; me: string; isAdmin?: boolean; showPoints: boolean
  onOpen: (o: Occ) => void; onDone?: (o: Occ) => void; onTake?: (o: Occ) => void; index?: number
}) {
  const done = o.status === 'done'
  const missed = o.status === 'missed'
  const mine = o.assignee?.id === me
  const li = useRef<HTMLLIElement>(null)
  const check = useRef<HTMLButtonElement>(null)
  const markDone = () => {
    if (!done) { confetti(check.current); buzz(18) }
    replay(check.current, 'anim-check')
    onDone?.(o)
  }
  const takeIt = () => { replay(li.current, 'anim-glow'); buzz(); onTake?.(o) }
  return (
    <li ref={li} style={{ '--i': index } as CSSProperties} className={cn('anim-item flex items-center gap-3 rounded-[16px] border bg-card p-3',
      missed ? 'border-[#6B3A33]' : mine && !done ? 'border-edge' : 'border-line', done && 'opacity-60')}>
      <button type="button" onClick={() => onOpen(o)} className="flex min-w-0 grow cursor-pointer items-center gap-3 bg-transparent text-left text-ink">
        <ChoreIcon icon={o.emoji} />
        <span className="flex min-w-0 flex-col gap-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className={cn('truncate text-[15.5px] font-semibold', done && 'line-through decoration-mute')}>{o.name}</span>
            {showPoints && <Points n={o.points} />}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-mute">
            {o.assignee ? <><Mini p={o.assignee} /><span className="truncate">{mine ? 'Tu' : o.assignee.name}</span></> : <span>Libero</span>}
            {o.locked && <Lock className="size-3.5 shrink-0" aria-label="Assegnato a mano" />}
            {(missed || !o.assignee) && <span className={cn('shrink-0', missed && 'text-accentink')}>· {shortDay(o.day, today)}</span>}
          </span>
        </span>
      </button>
      {onTake && !o.assignee && !missed && (
        <Button variant="secondary" className="h-10 shrink-0 px-3.5 text-[14px]" onClick={takeIt}>
          <Hand className="size-4" aria-hidden />Prendo io
        </Button>
      )}
      {missed && (
        <Button variant="secondary" className="h-10 shrink-0 px-3.5 text-[14px]" onClick={() => onOpen(o)}>
          <CalendarClock className="size-4" aria-hidden />Sposta
        </Button>
      )}
      {onDone && o.assignee && !missed && (mine || isAdmin) && (
        <button ref={check} type="button" onClick={markDone} aria-label={done ? `Segna ${o.name} come da fare` : `Segna ${o.name} come fatto`}
          aria-pressed={done}
          className={cn('flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-2',
            done ? 'border-pri bg-pri text-onpri' : 'border-edge bg-transparent text-transparent hover:border-pri hover:text-pri')}>
          <Check className="size-5" strokeWidth={3} aria-hidden />
        </button>
      )}
    </li>
  )
}

export function OggiView({ occs, today, me, isAdmin = false, showPoints, onlyMine, setOnlyMine, onOpen, onDone, onTake, onShowAll, extra }: {
  occs: Occ[]; today: string; me: string; isAdmin?: boolean; showPoints: boolean; extra?: ReactNode
  onlyMine: boolean; setOnlyMine: (v: boolean) => void
  onOpen: (o: Occ) => void; onDone: (o: Occ) => void; onTake: (o: Occ) => void; onShowAll: () => void
}) {
  const g = groupForToday(occs, today, { onlyMine: onlyMine ? me : undefined, me, freeDays: 3 })
  const empty = !g.missed.length && !g.free.length && !g.days.length && !g.freeMore
  let n = 0
  const card = (o: Occ) => <OccCard key={o.id} index={n++} o={o} today={today} me={me} isAdmin={isAdmin} showPoints={showPoints} onOpen={onOpen} onDone={onDone} onTake={onTake} />
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-pressed={onlyMine} onClick={() => setOnlyMine(!onlyMine)}
          className={cn('h-9 cursor-pointer rounded-full border px-3.5 text-[13.5px] font-semibold',
            onlyMine ? 'border-pri bg-tint text-tintink' : 'border-line bg-card text-soft')}>
          Solo i miei
        </button>
        {extra}
      </div>
      {!!g.missed.length && (
        <section className="flex flex-col gap-2">
          <SectionTitle tone="accent" count={g.missed.length}>Non fatti</SectionTitle>
          <ul className="flex flex-col gap-2">{g.missed.map(card)}</ul>
        </section>
      )}
      {(!!g.free.length || g.freeMore > 0) && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <SectionTitle tone="amber" count={g.free.length || undefined}>Da prendere</SectionTitle>
            <button type="button" onClick={onShowAll} className="h-9 cursor-pointer rounded-full bg-transparent px-2 text-[13.5px] font-semibold text-tintink hover:text-ink">
              Mostra tutti
            </button>
          </div>
          {g.free.length
            ? <ul className="flex flex-col gap-2">{g.free.map(card)}</ul>
            : <p className="pl-1 text-[13.5px] text-mute">Niente nei prossimi 3 giorni.</p>}
        </section>
      )}
      {g.days.map(({ day, items }) => (
        <section key={day} className="flex flex-col gap-2">
          <SectionTitle>{dayTitle(day, today)}</SectionTitle>
          <ul className="flex flex-col gap-2">{items.map(card)}</ul>
        </section>
      ))}
      {empty && (
        <p className="px-1 pt-10 text-center text-[15px] text-mute">
          {onlyMine ? 'Nessun turno per te nei prossimi 7 giorni.' : 'Nessun turno nei prossimi 7 giorni.'}
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
// Pannello di un turno (tocco su una carta)
// ---------------------------------------------------------------------

export function OccSheet({ o, today, me, isAdmin, people, onClose, onDone, onTake, onAssign, onMove, onSwap }: {
  o: Occ; today: string; me: string; isAdmin: boolean; people: Person[]
  onClose: () => void; onDone: (o: Occ) => void; onTake: (o: Occ) => void
  onAssign: (o: Occ, p: Person | null) => void; onMove: (o: Occ, day: string) => void; onSwap?: (o: Occ) => void
}) {
  useScrollLock()
  const [pickDay, setPickDay] = useState(false)
  const [day, setDay] = useState(addDays(today, 1))
  const mine = o.assignee?.id === me
  const done = o.status === 'done'
  const missed = o.status === 'missed'
  return (
    <Portal>
    <div className="anim-fade fixed inset-0 z-30 flex touch-none items-end justify-center bg-black/50 md:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={o.name} onClick={(e) => e.stopPropagation()}
        className="anim-sheet flex max-h-[88dvh] w-full max-w-md flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-[22px] border border-line bg-card p-5 pb-[max(20px,env(safe-area-inset-bottom))] md:rounded-[22px]">
        <div className="flex items-start gap-3">
          <ChoreIcon icon={o.emoji} size={48} />
          <div className="flex min-w-0 grow flex-col">
            <h2 className="truncate text-[18px] font-bold">{o.name}</h2>
            <span className={cn('text-[14px]', missed ? 'text-accentink' : 'text-soft')}>
              {missed ? `Non fatto · ${shortDay(o.day, today)}` : dayTitle(o.day, today)}
              {done && ' · fatto'}
            </span>
          </div>
          <button type="button" onClick={onClose} aria-label="Chiudi" className="flex size-10 cursor-pointer items-center justify-center rounded-xl bg-transparent text-mute hover:text-ink">
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <div className="flex items-center gap-2 text-[14px] text-soft">
          {o.assignee ? <><Avatar text={o.assignee.initials} color={o.assignee.color} size={28} label={o.assignee.name} />{mine ? 'Tocca a te' : `Tocca a ${o.assignee.name}`}</> : 'Ancora libero'}
          {o.locked && <span className="ml-auto inline-flex items-center gap-1 text-[13px] text-mute"><Lock className="size-3.5" aria-hidden />Assegnato a mano</span>}
        </div>

        {!missed && o.assignee && (mine || isAdmin) && (
          <Button onClick={(e) => { if (!done) { confetti(e.currentTarget, 30); buzz(18) } onDone(o) }} variant={done ? 'secondary' : 'primary'}>
            <Check className="size-4" aria-hidden />{done ? 'Segna come da fare' : 'Fatto'}
          </Button>
        )}
        {!missed && !done && !mine && (
          <Button variant="secondary" onClick={() => onTake(o)}><Hand className="size-4" aria-hidden />Prendo io</Button>
        )}
        {onSwap && mine && !missed && !done && people.length > 1 && (
          <Button variant="secondary" onClick={() => onSwap(o)}><ArrowLeftRight className="size-4" aria-hidden />Proponi scambio</Button>
        )}

        {!done && (
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-soft">{missed ? 'Rimettilo in programma' : 'Sposta'}</span>
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => onMove(o, missed ? today : addDays(o.day, 1))}>
                {missed ? 'A oggi' : 'Al giorno dopo'}
              </Button>
              <Button variant="secondary" className="flex-1" onClick={() => setPickDay(!pickDay)}>Scegli giorno</Button>
            </div>
            {pickDay && (
              <div className="flex gap-2">
                <input type="date" value={day} min={today} onChange={(e) => setDay(e.target.value)} aria-label="Nuovo giorno"
                  className="h-12 min-w-0 grow rounded-xl border border-edge bg-field px-3 text-[16px] text-ink" />
                <Button onClick={() => day && onMove(o, day)}>Sposta</Button>
              </div>
            )}
          </div>
        )}

        {isAdmin && !done && (
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-soft">Assegna a</span>
            <div className="flex flex-wrap gap-2">
              {people.map((p) => {
                const on = o.assignee?.id === p.id
                return (
                  <button key={p.id} type="button" aria-pressed={on} onClick={() => onAssign(o, p)}
                    className={cn('flex h-10 cursor-pointer items-center gap-2 rounded-full border pl-1.5 pr-3.5 text-[14px] font-semibold',
                      on ? 'border-pri bg-tint text-tintink' : 'border-line bg-field text-soft')}>
                    <Mini p={p} />{p.id === me ? 'Io' : p.name}
                  </button>
                )
              })}
              {o.assignee && (
                <button type="button" onClick={() => onAssign(o, null)}
                  className="h-10 cursor-pointer rounded-full border border-line bg-field px-3.5 text-[14px] font-semibold text-mute">
                  Libera
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
    </Portal>
  )
}

// ---------------------------------------------------------------------
// Scheda Faccende
// ---------------------------------------------------------------------

export function FaccendeView({ chores, showPoints, onNew, onOpen, highlight }: {
  chores: Chore[]; showPoints: boolean; onNew: () => void; onOpen: (c: Chore) => void; highlight?: string | null
}) {
  return (
    <div className="flex flex-col gap-3">
      <Button onClick={onNew} className="self-stretch md:self-start"><Plus className="size-4" aria-hidden />Nuova faccenda</Button>
      {!chores.length && <p className="px-1 pt-10 text-center text-[15px] text-mute">Ancora nessuna faccenda.</p>}
      <ul className="flex flex-col gap-2">
        {chores.map((c, i) => (
          <li key={c.id} style={{ '--i': i } as CSSProperties} className={c.id === highlight ? 'anim-pop' : 'anim-item'}>
            <button type="button" onClick={() => onOpen(c)}
              className="flex w-full cursor-pointer items-center gap-3 rounded-[16px] border border-line bg-card p-3 text-left text-ink hover:border-edge">
              <ChoreIcon icon={c.emoji} />
              <span className="flex min-w-0 grow flex-col gap-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-[15.5px] font-semibold">{c.name}</span>
                  {showPoints && <Points n={c.points} />}
                </span>
                <span className="flex flex-col text-[13px] leading-snug text-mute"><span className="truncate">{repeatLabel(c.repeat)}</span><span className="truncate">{modeLabel(c)}</span></span>
              </span>
              <span className="flex shrink-0 -space-x-1.5">
                {c.people.slice(0, 4).map((p) => <span key={p.id} className="rounded-full ring-2 ring-card"><Mini p={p} /></span>)}
              </span>
              <ChevronRight className="size-4 shrink-0 text-mute" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------------------------------------------------------------------
// Modulo nuova / modifica faccenda
// ---------------------------------------------------------------------

export type ChoreDraft = Omit<Chore, 'id'> & { id?: string }


export function ChoreForm({ initial, people, me, today, showPoints = true, saving, error, onSave, onCancel, onDelete }: {
  initial?: Chore; people: Person[]; me: string; today: string; showPoints?: boolean; saving?: boolean; error?: ReactNode
  onSave: (d: ChoreDraft) => void; onCancel: () => void; onDelete?: () => void
}) {
  const [d, setD] = useState<ChoreDraft>(initial ? { ...initial, emoji: iconKey(initial.emoji) } : {
    name: '', emoji: DEFAULT_ICON, repeat: { kind: 'weekdays', days: [] }, startDay: today,
    mode: 'rotation', period: 'occurrence', order: 'round_robin', people, points: 1,
  })
  const set = (p: Partial<ChoreDraft>) => setD((x) => ({ ...x, ...p }))
  const r = d.repeat
  const toggleDay = (n: number) => {
    if (r.kind !== 'weekdays') return
    set({ repeat: { kind: 'weekdays', days: r.days.includes(n) ? r.days.filter((x) => x !== n) : [...r.days, n] } })
  }
  const togglePerson = (p: Person) => set({ people: d.people.some((x) => x.id === p.id) ? d.people.filter((x) => x.id !== p.id) : [...d.people, p] })
  const valid = d.name.trim() && (r.kind === 'every' ? r.n >= 1 : r.days.length > 0) && (d.mode === 'free' || d.people.length > 0)
  const label = 'text-[13px] font-semibold text-soft'

  return (
    <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); if (valid) onSave({ ...d, name: d.name.trim() }) }}>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="c-name" className={label}>Nome</label>
        <input id="c-name" value={d.name} onChange={(e) => set({ name: e.target.value })} maxLength={100} placeholder="Es. Lavastoviglie"
          className="h-12 rounded-xl border border-edge bg-field px-3.5 text-[16px] text-ink placeholder:text-mute" />
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={label}>Icona</span>
        <IconPicker value={d.emoji} onChange={(k) => set({ emoji: k })} />
      </div>

      <div className="flex flex-col gap-2">
        <span className={label}>Si ripete</span>
        <Segmented label="Si ripete" value={r.kind} onChange={(k) => set({ repeat: k === 'weekdays' ? { kind: 'weekdays', days: [] } : { kind: 'every', n: 3, unit: 'days' } })}
          options={[{ value: 'weekdays', label: 'Giorni della settimana' }, { value: 'every', label: 'Ogni tot' }]} />
        {r.kind === 'weekdays' ? (
          <div className="flex justify-between gap-1">
            {WEEKDAYS_SHORT.map((w, i) => (
              <button key={i} type="button" aria-pressed={r.days.includes(i + 1)} onClick={() => toggleDay(i + 1)}
                aria-label={['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'][i]}
                className={cn('flex size-11 cursor-pointer items-center justify-center rounded-full border text-[15px] font-bold',
                  r.days.includes(i + 1) ? 'border-pri bg-pri text-onpri' : 'border-line bg-field text-soft')}>{w}</button>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-[15px] text-soft">Ogni</span>
            <input type="number" inputMode="numeric" min={1} max={52} value={r.n} aria-label="Quante volte"
              onChange={(e) => set({ repeat: { ...r, n: Math.max(1, Math.min(52, Number(e.target.value) || 1)) } })}
              className="h-12 w-20 rounded-xl border border-edge bg-field px-3 text-center text-[16px] text-ink" />
            <Segmented className="grow" label="Unità" value={r.unit} onChange={(u) => set({ repeat: { ...r, unit: u } })}
              options={[{ value: 'days', label: 'giorni' }, { value: 'weeks', label: 'settimane' }]} />
          </div>
        )}
        <div className="flex items-center gap-2">
          <label htmlFor="c-start" className="text-[14px] text-mute">A partire da</label>
          <input id="c-start" type="date" value={d.startDay} onChange={(e) => set({ startDay: e.target.value })}
            className="h-11 grow rounded-xl border border-line bg-field px-3 text-[16px] text-ink" />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className={label}>Come si assegna</span>
        <Segmented<AssignMode> label="Come si assegna" value={d.mode} onChange={(m) => set({ mode: m })}
          options={[{ value: 'rotation', label: 'Giro automatico' }, { value: 'free', label: 'Lista libera' }]} />
        {d.mode === 'free' ? (
          <p className="text-[13px] text-mute">I turni restano liberi finché qualcuno non se li prende.</p>
        ) : (
          <>
            <Segmented<RotationPeriod> label="Ogni quanto passa" value={d.period} onChange={(p) => set({ period: p })}
              options={[{ value: 'occurrence', label: 'A ogni volta' }, { value: 'week', label: 'A settimana' }]} />
            <Segmented<RotationOrder> label="Ordine" value={d.order} onChange={(o) => set({ order: o })}
              options={[{ value: 'round_robin', label: 'A turno' }, { value: 'balanced', label: 'Equilibrato' }]} />
            <p className="text-[13px] text-mute">
              {d.order === 'balanced' ? 'Tocca a chi ha fatto meno negli ultimi 7 giorni.' : 'Gira nell’ordine qui sotto.'}
            </p>
            <PeopleOrder people={d.people} numbered={d.order === 'round_robin'} me={me}
              onChange={(list) => set({ people: list })} />
            {people.some((p) => !d.people.some((x) => x.id === p.id)) && (
              <div className="flex flex-wrap gap-2">
                {people.filter((p) => !d.people.some((x) => x.id === p.id)).map((p) => (
                  <button key={p.id} type="button" onClick={() => togglePerson(p)}
                    className="flex h-10 cursor-pointer items-center gap-2 rounded-full border border-dashed border-edge bg-transparent pl-1.5 pr-3.5 text-[14px] font-semibold text-mute">
                    <Mini p={p} />+ {p.id === me ? 'Io' : p.name}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {showPoints && <div className="flex flex-col gap-2">
        <span className={label}>Punti</span>
        <Segmented label="Punti" value={String(d.points)} onChange={(v) => set({ points: Number(v) })}
          options={[{ value: '1', label: '1 · leggera' }, { value: '2', label: '2 · media' }, { value: '3', label: '3 · pesante' }]} />
      </div>}

      {error}
      <div className="flex flex-col gap-2 md:flex-row-reverse">
        <Button type="submit" disabled={!valid} loading={saving} className="md:flex-1">Salva</Button>
        <Button type="button" variant="secondary" onClick={onCancel} className="md:flex-1">Annulla</Button>
      </div>
      {onDelete && <Button type="button" variant="ghost" className="text-danger" onClick={onDelete}>Elimina faccenda</Button>}
    </form>
  )
}

// ---------------------------------------------------------------------
// Scheda Statistiche
// ---------------------------------------------------------------------

export type StreakRow = { person: Person; current: number; best: number; badges: string[] }

export function StatsView({ period, setPeriod, stats, neglected, me, showPoints, streaks = [] }: {
  period: 'week' | 'month'; setPeriod: (p: 'week' | 'month') => void
  stats: PersonStats[]; neglected: NeglectedChore[]; me: string; showPoints: boolean; streaks?: StreakRow[]
}) {
  const ranked = rankStats(stats)
  const max = Math.max(1, ...ranked.map((s) => (showPoints ? s.points : s.done)))
  return (
    <div className="flex flex-col gap-5">
      <Segmented label="Periodo" value={period} onChange={setPeriod}
        options={[{ value: 'week', label: 'Questa settimana' }, { value: 'month', label: 'Questo mese' }]} />

      <section className="flex flex-col gap-2">
        <SectionTitle>Classifica</SectionTitle>
        <ol className="flex flex-col divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-card">
          {ranked.map((s, i) => {
            const v = showPoints ? s.points : s.done
            return (
              <li key={s.person.id} className="flex flex-col gap-2 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <span className="w-5 text-center text-[15px] font-bold text-mute">
                    {i === 0 && v > 0 ? <Trophy className="size-[18px] text-amberink" aria-label="Primo posto" /> : i + 1}
                  </span>
                  <Avatar text={s.person.initials} color={s.person.color} size={34} label={s.person.name} />
                  <span className="grow truncate text-[15.5px] font-semibold">{s.person.id === me ? `${s.person.name} (tu)` : s.person.name}</span>
                  <span className="flex items-baseline gap-1">
                    <span className="text-[24px] font-bold tabular-nums">{v}</span>
                    <span className="text-[13px] text-mute">{showPoints ? 'pt' : v === 1 ? 'turno' : 'turni'}</span>
                  </span>
                </div>
                <div className="ml-8 h-2 overflow-hidden rounded-full bg-field">
                  <div className="h-full rounded-full" style={{ width: `${(v / max) * 100}%`, background: s.person.color }} />
                </div>
                <span className="ml-8 text-[13px] text-mute">
                  {s.done} {s.done === 1 ? 'fatto' : 'fatti'}
                  {s.missed > 0 && <span className="text-accentink"> · {s.missed} non {s.missed === 1 ? 'fatto' : 'fatti'}</span>}
                </span>
              </li>
            )
          })}
        </ol>
      </section>

      {!!streaks.length && (
        <section className="flex flex-col gap-2">
          <SectionTitle tone="amber">Serie e traguardi</SectionTitle>
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-card">
            {[...streaks].sort((a, b) => b.current - a.current || b.best - a.best).map((s) => (
              <li key={s.person.id} className="flex flex-col gap-2 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <Avatar text={s.person.initials} color={s.person.color} size={34} label={s.person.name} />
                  <span className="grow truncate text-[15.5px] font-semibold">{s.person.id === me ? `${s.person.name} (tu)` : s.person.name}</span>
                  <span className="flex flex-col items-end leading-tight">
                    <span className="flex items-baseline gap-1">
                      <span aria-hidden className={cn('text-[18px]', !s.current && 'opacity-30 grayscale')}>🔥</span>
                      <span className="text-[22px] font-bold tabular-nums">{s.current}</span>
                      <span className="text-[13px] text-mute">{s.current === 1 ? 'giorno' : 'giorni'}</span>
                    </span>
                    <span className="text-[12px] text-mute">record {s.best}</span>
                  </span>
                </div>
                {!!s.badges.length && (
                  <div className="ml-[46px] flex flex-wrap gap-1.5">
                    {s.badges.map((b) => BADGES[b] && (
                      <span key={b} className="inline-flex items-center gap-1 rounded-full bg-amberbg px-2 py-0.5 text-[12px] font-semibold text-amberink">
                        <span aria-hidden>{BADGES[b].emoji}</span>{BADGES[b].label}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="pl-1 text-[12.5px] text-mute">Un giorno conta se hai fatto tutti i tuoi turni.</p>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <SectionTitle tone="accent">Più trascurate</SectionTitle>
        {neglected.length ? (
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-card">
            {neglected.map((n) => (
              <li key={n.name} className="flex items-center gap-3 px-4 py-3">
                <ChoreIcon icon={n.emoji} size={36} />
                <span className="grow truncate text-[15px] font-semibold">{n.name}</span>
                <span className="text-right text-[13px] text-mute">
                  {n.missed > 0 && <span className="text-accentink">{n.missed} non {n.missed === 1 ? 'fatto' : 'fatti'}</span>}
                  {n.missed > 0 && n.leftFree > 0 && ' · '}
                  {n.leftFree > 0 && <span>{n.leftFree} {n.leftFree === 1 ? 'rimasto libero' : 'rimasti liberi'}</span>}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-1 text-[14px] text-mute">Niente di trascurato. Bravi.</p>
        )}
      </section>
    </div>
  )
}

// ---------------------------------------------------------------------
// Contenitore con le tre schede
// ---------------------------------------------------------------------

export function TurniTabs({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  return (
    <Segmented<Tab> label="Sezioni dei turni" value={tab} onChange={setTab}
      options={[{ value: 'oggi', label: 'Oggi' }, { value: 'faccende', label: 'Faccende' }, { value: 'statistiche', label: 'Statistiche' }]} />
  )
}

// ---------------------------------------------------------------------
// Pagina Mostra tutti: tutti i turni liberi in arrivo
// ---------------------------------------------------------------------

export function FreeAllView({ occs, today, me, showPoints, onOpen, onTake }: {
  occs: Occ[]; today: string; me: string; showPoints: boolean
  onOpen: (o: Occ) => void; onTake: (o: Occ) => void
}) {
  const days = freeByDay(occs, today)
  let n = 0
  if (!days.length) return <p className="px-1 pt-10 text-center text-[15px] text-mute">Nessun turno libero in arrivo.</p>
  return (
    <div className="flex flex-col gap-5">
      {days.map(({ day, items }) => (
        <section key={day} className="flex flex-col gap-2">
          <SectionTitle count={items.length}>{dayTitle(day, today)}</SectionTitle>
          <ul className="flex flex-col gap-2">
            {items.map((o) => <OccCard key={o.id} index={n++} o={o} today={today} me={me} showPoints={showPoints} onOpen={onOpen} onTake={onTake} />)}
          </ul>
        </section>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------
// Persone del giro in ordine, da trascinare (dito o mouse) per riordinarle
// ---------------------------------------------------------------------

const ROW = 56 // altezza riga (48) + spazio (8)

export function PeopleOrder({ people, numbered, me, onChange }: {
  people: Person[]; numbered: boolean; me: string; onChange: (list: Person[]) => void
}) {
  const [drag, setDrag] = useState<{ from: number; startY: number; dy: number } | null>(null)
  const target = drag ? Math.max(0, Math.min(people.length - 1, drag.from + Math.round(drag.dy / ROW))) : -1
  const down = (i: number) => (e: RPointerEvent<HTMLElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ from: i, startY: e.clientY, dy: 0 })
  }
  const move = (e: RPointerEvent<HTMLElement>) => { if (drag) setDrag({ ...drag, dy: e.clientY - drag.startY }) }
  const up = () => {
    if (!drag) return
    if (target !== drag.from) {
      const list = [...people]
      const [p] = list.splice(drag.from, 1)
      list.splice(target, 0, p)
      onChange(list)
      buzz(8)
    }
    setDrag(null)
  }
  const nudge = (i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= people.length) return
    const list = [...people]
    ;[list[i], list[j]] = [list[j], list[i]]
    onChange(list)
  }
  if (!people.length) return <p className="text-[13px] text-mute">Aggiungi almeno una persona.</p>
  return (
    <ul className="relative flex flex-col gap-2" aria-label="Ordine del giro">
      {people.map((p, i) => {
        let y = 0
        if (drag) {
          if (i === drag.from) y = drag.dy
          else if (drag.from < target && i > drag.from && i <= target) y = -ROW
          else if (drag.from > target && i < drag.from && i >= target) y = ROW
        }
        const dragging = drag?.from === i
        return (
          <li key={p.id}
            style={{ transform: y ? `translateY(${y}px)` : undefined, transition: dragging ? 'none' : 'transform 160ms ease', zIndex: dragging ? 2 : undefined }}
            className={cn('flex h-12 items-center gap-2 rounded-xl border bg-field pl-1 pr-1.5', dragging ? 'border-pri shadow-lg' : 'border-line')}>
            <button type="button" aria-label={`Trascina ${p.name}`} onPointerDown={down(i)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
              onKeyDown={(e) => { if (e.key === 'ArrowUp') { e.preventDefault(); nudge(i, -1) } if (e.key === 'ArrowDown') { e.preventDefault(); nudge(i, 1) } }}
              className="flex size-10 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg bg-transparent text-mute active:cursor-grabbing">
              <GripVertical className="size-5" aria-hidden />
            </button>
            {numbered
              ? <span className="flex size-[26px] shrink-0 items-center justify-center rounded-full text-[13px] font-bold" style={{ background: p.color, color: textOn(p.color) }}>{i + 1}</span>
              : <Avatar text={p.initials} color={p.color} size={26} label={p.name} />}
            <span className="grow truncate text-[15px] font-semibold">{p.id === me ? 'Io' : p.name}</span>
            <button type="button" aria-label={`Togli ${p.name} dal giro`} onClick={() => onChange(people.filter((x) => x.id !== p.id))}
              className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-transparent text-mute hover:text-ink">
              <X className="size-4" aria-hidden />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

// ---------------------------------------------------------------------
// Festa al traguardo
// ---------------------------------------------------------------------

export function Celebration({ badges, onClose }: { badges: string[]; onClose: () => void }) {
  useScrollLock()
  const ref = useRef<HTMLDivElement>(null)
  const first = BADGES[badges[0]]
  useEffect(() => {
    confetti(ref.current, 40)
    buzz(30)
    const t = window.setTimeout(onClose, 3500)
    return () => window.clearTimeout(t)
  }, [onClose])
  if (!first) return null
  return (
    <Portal>
    <div className="anim-fade fixed inset-0 z-40 flex touch-none items-center justify-center bg-black/55 px-6" onClick={onClose} role="status">
      <div ref={ref} className="anim-pop flex w-full max-w-xs flex-col items-center gap-2 rounded-[22px] border border-edge bg-card px-6 py-7 text-center">
        <span aria-hidden className="text-[56px] leading-none">{first.emoji}</span>
        <span className="text-[14px] font-semibold text-amberink">Traguardo raggiunto</span>
        <span className="text-[22px] font-bold">{first.label}</span>
        {badges.length > 1 && <span className="text-[13px] text-mute">e altri {badges.length - 1}</span>}
      </div>
    </div>
    </Portal>
  )
}

// ---------------------------------------------------------------------
// Estrai: a chi tocca il prossimo turno di una faccenda (solo amministratori)
// ---------------------------------------------------------------------

export function ExtractButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-edge bg-card px-3.5 text-[13.5px] font-semibold text-tintink hover:border-pri">
      <Dices className="size-4" aria-hidden />Estrai
    </button>
  )
}

function randomIndex(n: number): number {
  try {
    const a = new Uint32Array(1)
    crypto.getRandomValues(a)
    return a[0] % n
  } catch {
    return Math.floor(Math.random() * n)
  }
}

export function ExtractSheet({ chores, people, me, today, onFindNext, onAssign, onClose }: {
  chores: Chore[]; people: Person[]; me: string; today: string
  onFindNext: (c: Chore) => Promise<Occ | null>
  onAssign: (o: Occ, p: Person) => Promise<boolean>
  onClose: () => void
}) {
  useScrollLock()
  const [chore, setChore] = useState<Chore | null>(null)
  const [occ, setOcc] = useState<Occ | null | undefined>(undefined)
  const [chosen, setChosen] = useState<string[]>(people.map((p) => p.id))
  const [phase, setPhase] = useState<'pick' | 'people' | 'rolling' | 'done'>('pick')
  const [lit, setLit] = useState(-1)
  const [winner, setWinner] = useState<Person | null>(null)
  const [failed, setFailed] = useState(false)
  const winRef = useRef<HTMLDivElement>(null)
  const pool = people.filter((p) => chosen.includes(p.id))

  const pick = async (c: Chore) => {
    setChore(c); setOcc(undefined); setPhase('people')
    setOcc(await onFindNext(c))
  }
  const roll = () => {
    if (!occ || pool.length < 2) return
    const w = randomIndex(pool.length)
    setPhase('rolling')
    const finish = async () => {
      setLit(w); setWinner(pool[w])
      const ok = await onAssign(occ, pool[w])
      setFailed(!ok)
      setPhase('done')
      if (ok) { requestAnimationFrame(() => confetti(winRef.current, 36)); buzz(30) }
    }
    if (reducedMotion()) { finish(); return }
    // gira tra le persone rallentando, e si ferma sull'estratto
    const steps = pool.length * 3 + w + 1
    let i = 0
    const tick = () => {
      setLit(i % pool.length)
      buzz(4)
      i++
      if (i >= steps) { window.setTimeout(finish, 350); return }
      const t = i / steps
      window.setTimeout(tick, 60 + Math.pow(t, 2.4) * 380)
    }
    tick()
  }

  return (
    <Portal>
    <div className="anim-fade fixed inset-0 z-30 flex touch-none items-end justify-center bg-black/50 md:items-center" onClick={phase === 'rolling' ? undefined : onClose}>
      <div role="dialog" aria-modal="true" aria-label="Estrai" onClick={(e) => e.stopPropagation()}
        className="anim-sheet flex max-h-[88dvh] w-full max-w-md flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-[22px] border border-line bg-card p-5 pb-[max(20px,env(safe-area-inset-bottom))] md:rounded-[22px]">
        <div className="flex items-center gap-2">
          {phase === 'people' && (
            <button type="button" onClick={() => setPhase('pick')} aria-label="Indietro" className="flex size-10 cursor-pointer items-center justify-center rounded-xl bg-transparent text-mute hover:text-ink">
              <ChevronLeft className="size-5" aria-hidden />
            </button>
          )}
          <h2 className="flex min-w-0 grow items-center gap-1.5 text-[18px] font-bold">
            {phase === 'pick' ? 'Estrai: quale faccenda?' : chore ? <><ChoreIcon icon={chore.emoji} size={30} /><span className="truncate">{chore.name}</span></> : ''}
          </h2>
          {phase !== 'rolling' && (
            <button type="button" onClick={onClose} aria-label="Chiudi" className="flex size-10 cursor-pointer items-center justify-center rounded-xl bg-transparent text-mute hover:text-ink">
              <X className="size-5" aria-hidden />
            </button>
          )}
        </div>

        {phase === 'pick' && (
          chores.length ? (
            <ul className="flex flex-col gap-2">
              {chores.map((c, i) => (
                <li key={c.id} style={{ '--i': i } as CSSProperties} className="anim-item">
                  <button type="button" onClick={() => pick(c)}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-[14px] border border-line bg-field p-2.5 text-left text-ink hover:border-edge">
                    <ChoreIcon icon={c.emoji} size={38} />
                    <span className="grow truncate text-[15px] font-semibold">{c.name}</span>
                    <ChevronRight className="size-4 text-mute" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="text-[14px] text-mute">Ancora nessuna faccenda.</p>
        )}

        {phase !== 'pick' && (
          <>
            <p className="text-[14px] text-soft">
              {occ === undefined ? 'Cerco il prossimo turno…'
                : occ === null ? 'Nessun turno in arrivo per questa faccenda.'
                : <>Prossimo turno: <b className="text-ink">{dayTitle(occ.day, today).toLowerCase()}</b>{occ.assignee ? <> · ora è di {occ.assignee.id === me ? 'te' : occ.assignee.name}</> : ' · ancora libero'}</>}
            </p>
            <div className="grid grid-cols-3 gap-2" aria-live="polite">
              {(phase === 'people' ? people : pool).map((p, i) => {
                const on = phase === 'people' ? chosen.includes(p.id) : true
                const isLit = phase !== 'people' && i === lit
                const won = phase === 'done' && winner?.id === p.id
                return (
                  <button key={p.id} type="button" disabled={phase !== 'people'} aria-pressed={phase === 'people' ? on : undefined}
                    onClick={() => setChosen(on ? chosen.filter((x) => x !== p.id) : [...chosen, p.id])}
                    className={cn('flex flex-col items-center gap-1.5 rounded-[14px] border px-2 py-3 transition-[transform,opacity,border-color] duration-100',
                      phase === 'people' ? 'cursor-pointer' : 'cursor-default',
                      on ? 'opacity-100' : 'opacity-35',
                      isLit ? 'scale-[1.06] border-pri bg-tint' : 'border-line bg-field',
                      phase === 'done' && !won && 'opacity-35')}>
                    <span ref={won ? winRef : undefined} className="inline-flex"><Avatar text={p.initials} color={p.color} size={44} label={p.name} /></span>
                    <span className="max-w-full truncate text-[13.5px] font-semibold">{p.id === me ? 'Io' : p.name}</span>
                  </button>
                )
              })}
            </div>
            {phase === 'people' && (
              <>
                <p className="text-[12.5px] text-mute">Tocca una persona per toglierla dall'estrazione.</p>
                <Button onClick={roll} disabled={!occ || pool.length < 2}><Dices className="size-4" aria-hidden />Estrai</Button>
              </>
            )}
            {phase === 'rolling' && <p className="text-center text-[15px] font-semibold text-soft">Estrazione in corso…</p>}
            {phase === 'done' && winner && (
              <div className="anim-pop flex flex-col items-center gap-1 text-center">
                {failed
                  ? <span className="text-[15px] text-accentink">Estratto {winner.name}, ma non sono riuscito ad assegnare il turno.</span>
                  : <>
                      <span className="text-[22px] font-bold">Tocca a {winner.id === me ? 'te' : winner.name}</span>
                      <span className="text-[14px] text-soft">{occ ? dayTitle(occ.day, today) : ''}</span>
                    </>}
                <Button variant="secondary" className="mt-3 self-stretch" onClick={onClose}>Chiudi</Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
    </Portal>
  )
}

// ---------------------------------------------------------------------
// Scelta dell'icona, divisa per stanza
// ---------------------------------------------------------------------

export function IconPicker({ value, onChange }: { value: string; onChange: (k: string) => void }) {
  return (
    <div className="flex max-h-[300px] flex-col gap-3 overflow-y-auto overscroll-contain rounded-xl border border-line bg-field p-3">
      {ICON_GROUPS.map((g) => (
        <div key={g.name} className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-semibold text-mute">{g.name}</span>
          <div className="grid grid-cols-6 gap-1.5">
            {g.icons.map(([k, label, Icon]) => (
              <button key={k} type="button" aria-pressed={value === k} aria-label={label} title={label} onClick={() => onChange(k)}
                className={cn('flex aspect-square cursor-pointer items-center justify-center rounded-xl border',
                  value === k ? 'border-pri bg-tint' : 'border-transparent bg-transparent hover:border-line')}>
                <Icon className="size-6" style={{ color: g.color }} strokeWidth={1.7} />
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------
// Scambi: richieste in arrivo e inviate, e pannello per proporne uno
// ---------------------------------------------------------------------

function turnText(t: SwapTurn, today: string) {
  return `${t.name} ${shortDay(t.day, today)}`
}

export function SwapBanner({ swaps, today, onAnswer, onCancel }: {
  swaps: Swap[]; today: string
  onAnswer: (s: Swap, accept: boolean) => void; onCancel: (s: Swap) => void
}) {
  if (!swaps.length) return null
  return (
    <section className="flex flex-col gap-2">
      <SectionTitle tone="amber" count={swaps.length}>Scambi</SectionTitle>
      <ul className="flex flex-col gap-2">
        {swaps.map((s, i) => (
          <li key={s.id} style={{ '--i': i } as CSSProperties} className="anim-item flex flex-col gap-3 rounded-[16px] border border-edge bg-card p-3.5">
            <div className="flex items-start gap-3">
              <Avatar text={(s.incoming ? s.from : s.to).initials} color={(s.incoming ? s.from : s.to).color} size={34} label={(s.incoming ? s.from : s.to).name} />
              <div className="flex min-w-0 flex-col gap-0.5 text-[14.5px]">
                {s.incoming ? (
                  s.toOcc ? <>
                    <span className="font-semibold">{s.from.name} ti propone uno scambio</span>
                    <span className="text-soft">Tu fai {turnText(s.fromOcc, today)}</span>
                    <span className="text-soft">{s.from.name} fa {turnText(s.toOcc, today)}</span>
                  </> : <>
                    <span className="font-semibold">{s.from.name} ti chiede di prendere</span>
                    <span className="text-soft">{turnText(s.fromOcc, today)}</span>
                  </>
                ) : <>
                  <span className="font-semibold">In attesa di {s.to.name}</span>
                  <span className="text-soft">{s.toOcc ? `${turnText(s.fromOcc, today)} ⇄ ${turnText(s.toOcc, today)}` : `Cedi ${turnText(s.fromOcc, today)}`}</span>
                </>}
              </div>
            </div>
            {s.incoming ? (
              <div className="flex gap-2">
                <Button className="h-11 flex-1" onClick={() => onAnswer(s, true)}><Check className="size-4" aria-hidden />Accetta</Button>
                <Button variant="secondary" className="h-11 flex-1" onClick={() => onAnswer(s, false)}>Rifiuta</Button>
              </div>
            ) : (
              <Button variant="ghost" className="h-10 self-start px-2 text-[14px]" onClick={() => onCancel(s)}>Annulla richiesta</Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function SwapSheet({ o, people, me, today, loadTurns, onSend, onClose }: {
  o: Occ; people: Person[]; me: string; today: string
  loadTurns: (p: Person) => Promise<SwapTurn[]>
  onSend: (to: Person, toTurn: SwapTurn | null) => Promise<boolean>
  onClose: () => void
}) {
  useScrollLock()
  const [who, setWho] = useState<Person | null>(null)
  const [turns, setTurns] = useState<SwapTurn[] | null>(null)
  const [pick, setPick] = useState<string>('cedi')
  const [sending, setSending] = useState(false)
  const others = people.filter((p) => p.id !== me)
  const choose = async (p: Person) => {
    setWho(p); setTurns(null); setPick('cedi')
    setTurns(await loadTurns(p))
  }
  const send = async () => {
    if (!who) return
    setSending(true)
    const ok = await onSend(who, pick === 'cedi' ? null : turns?.find((t) => t.id === pick) ?? null)
    setSending(false)
    if (ok) onClose()
  }
  return (
    <Portal>
      <div className="anim-fade fixed inset-0 z-30 flex touch-none items-end justify-center bg-black/50 md:items-center" onClick={onClose}>
        <div role="dialog" aria-modal="true" aria-label="Proponi scambio" onClick={(e) => e.stopPropagation()}
          className="anim-sheet flex max-h-[88dvh] w-full max-w-md flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-[22px] border border-line bg-card p-5 pb-[max(20px,env(safe-area-inset-bottom))] md:rounded-[22px]">
          <div className="flex items-center gap-2">
            {who && (
              <button type="button" onClick={() => setWho(null)} aria-label="Indietro" className="flex size-10 cursor-pointer items-center justify-center rounded-xl bg-transparent text-mute hover:text-ink">
                <ChevronLeft className="size-5" aria-hidden />
              </button>
            )}
            <h2 className="grow text-[18px] font-bold">{who ? `Scambio con ${who.name}` : 'Proponi scambio'}</h2>
            <button type="button" onClick={onClose} aria-label="Chiudi" className="flex size-10 cursor-pointer items-center justify-center rounded-xl bg-transparent text-mute hover:text-ink">
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-field px-3 py-2.5 text-[14px] text-soft">
            <ChoreIcon icon={o.emoji} size={30} />
            <span>Il tuo turno: <b className="text-ink">{o.name}</b>, {dayTitle(o.day, today).toLowerCase()}</span>
          </div>

          {!who ? (
            <>
              <span className="text-[13px] font-semibold text-soft">Con chi?</span>
              <div className="grid grid-cols-3 gap-2">
                {others.map((p) => (
                  <button key={p.id} type="button" onClick={() => choose(p)}
                    className="flex cursor-pointer flex-col items-center gap-1.5 rounded-[14px] border border-line bg-field px-2 py-3 hover:border-edge">
                    <Avatar text={p.initials} color={p.color} size={44} label={p.name} />
                    <span className="max-w-full truncate text-[13.5px] font-semibold">{p.name}</span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <span className="text-[13px] font-semibold text-soft">In cambio</span>
              <div role="radiogroup" aria-label="In cambio" className="flex flex-col gap-2">
                <button type="button" role="radio" aria-checked={pick === 'cedi'} onClick={() => setPick('cedi')}
                  className={cn('flex cursor-pointer items-center gap-3 rounded-[14px] border p-3 text-left text-ink', pick === 'cedi' ? 'border-pri bg-tint' : 'border-line bg-field')}>
                  <Hand className="size-5 text-amberink" aria-hidden />
                  <span className="flex flex-col"><span className="text-[15px] font-semibold">Niente, glielo cedo</span><span className="text-[13px] text-mute">{who.name} si prende il tuo turno</span></span>
                </button>
                {turns === null ? <Spinner /> : turns.map((t) => (
                  <button key={t.id} type="button" role="radio" aria-checked={pick === t.id} onClick={() => setPick(t.id)}
                    className={cn('flex cursor-pointer items-center gap-3 rounded-[14px] border p-2.5 text-left text-ink', pick === t.id ? 'border-pri bg-tint' : 'border-line bg-field')}>
                    <ChoreIcon icon={t.icon} size={34} />
                    <span className="flex min-w-0 flex-col"><span className="truncate text-[15px] font-semibold">{t.name}</span><span className="text-[13px] text-mute">{dayTitle(t.day, today)}</span></span>
                  </button>
                ))}
                {turns !== null && !turns.length && <p className="pl-1 text-[13px] text-mute">{who.name} non ha turni nei prossimi 14 giorni.</p>}
              </div>
              <Button onClick={send} loading={sending}><ArrowLeftRight className="size-4" aria-hidden />Invia richiesta</Button>
            </>
          )}
        </div>
      </div>
    </Portal>
  )
}
