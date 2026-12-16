// Schermate della sezione Turni: ricevono i dati già pronti e avvisano con le callback.
// Le usa sia la pagina vera (con Supabase) sia l'anteprima (con dati finti).
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { CalendarClock, Check, ChevronRight, Hand, Lock, Plus, Trophy, X } from 'lucide-react'
import { Avatar, Button, textOn } from '../../components/ui'
import { cn } from '../../lib/utils'
import { buzz, confetti, replay } from '../../lib/motion'
import {
  addDays, dayTitle, freeByDay, groupForToday, modeLabel, rankStats, repeatLabel, shortDay, WEEKDAYS_SHORT,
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

function Emoji({ e, size = 44 }: { e: string; size?: number }) {
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center rounded-[13px] bg-accentbg"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.5) }}>{e}</span>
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

function OccCard({ o, today, me, showPoints, onOpen, onDone, onTake, index = 0 }: {
  o: Occ; today: string; me: string; showPoints: boolean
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
        <Emoji e={o.emoji} />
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
      {onTake && !o.assignee && (
        <Button variant="secondary" className="h-10 shrink-0 px-3.5 text-[14px]" onClick={takeIt}>
          <Hand className="size-4" aria-hidden />Prendo io
        </Button>
      )}
      {missed && (
        <Button variant="secondary" className="h-10 shrink-0 px-3.5 text-[14px]" onClick={() => onOpen(o)}>
          <CalendarClock className="size-4" aria-hidden />Sposta
        </Button>
      )}
      {onDone && o.assignee && !missed && (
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

export function OggiView({ occs, today, me, showPoints, onlyMine, setOnlyMine, onOpen, onDone, onTake, onShowAll }: {
  occs: Occ[]; today: string; me: string; showPoints: boolean
  onlyMine: boolean; setOnlyMine: (v: boolean) => void
  onOpen: (o: Occ) => void; onDone: (o: Occ) => void; onTake: (o: Occ) => void; onShowAll: () => void
}) {
  const g = groupForToday(occs, today, { onlyMine: onlyMine ? me : undefined, me, freeDays: 3 })
  const empty = !g.missed.length && !g.free.length && !g.days.length && !g.freeMore
  let n = 0
  const card = (o: Occ) => <OccCard key={o.id} index={n++} o={o} today={today} me={me} showPoints={showPoints} onOpen={onOpen} onDone={onDone} onTake={onTake} />
  return (
    <div className="flex flex-col gap-5">
      <div className="flex">
        <button type="button" aria-pressed={onlyMine} onClick={() => setOnlyMine(!onlyMine)}
          className={cn('h-9 cursor-pointer rounded-full border px-3.5 text-[13.5px] font-semibold',
            onlyMine ? 'border-pri bg-tint text-tintink' : 'border-line bg-card text-soft')}>
          Solo i miei
        </button>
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

export function OccSheet({ o, today, me, isAdmin, people, onClose, onDone, onTake, onAssign, onMove }: {
  o: Occ; today: string; me: string; isAdmin: boolean; people: Person[]
  onClose: () => void; onDone: (o: Occ) => void; onTake: (o: Occ) => void
  onAssign: (o: Occ, p: Person | null) => void; onMove: (o: Occ, day: string) => void
}) {
  const [pickDay, setPickDay] = useState(false)
  const [day, setDay] = useState(addDays(today, 1))
  const mine = o.assignee?.id === me
  const done = o.status === 'done'
  const missed = o.status === 'missed'
  return (
    <div className="anim-fade fixed inset-0 z-30 flex items-end justify-center bg-black/50 md:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={o.name} onClick={(e) => e.stopPropagation()}
        className="anim-sheet flex w-full max-w-md flex-col gap-4 rounded-t-[22px] border border-line bg-card p-5 pb-[max(20px,env(safe-area-inset-bottom))] md:rounded-[22px]">
        <div className="flex items-start gap-3">
          <Emoji e={o.emoji} size={48} />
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

        {!missed && o.assignee && (
          <Button onClick={(e) => { if (!done) { confetti(e.currentTarget, 30); buzz(18) } onDone(o) }} variant={done ? 'secondary' : 'primary'}>
            <Check className="size-4" aria-hidden />{done ? 'Segna come da fare' : 'Fatto'}
          </Button>
        )}
        {!missed && !done && !mine && (
          <Button variant="secondary" onClick={() => onTake(o)}><Hand className="size-4" aria-hidden />Prendo io</Button>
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
              <Emoji e={c.emoji} />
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

const EMOJIS = ['🧽', '🍽️', '🧺', '🗑️', '🧹', '🛁', '🪴', '🐾', '🛒', '🍳', '🪟', '🛏️']

export function ChoreForm({ initial, people, me, today, showPoints = true, saving, error, onSave, onCancel, onDelete }: {
  initial?: Chore; people: Person[]; me: string; today: string; showPoints?: boolean; saving?: boolean; error?: ReactNode
  onSave: (d: ChoreDraft) => void; onCancel: () => void; onDelete?: () => void
}) {
  const [d, setD] = useState<ChoreDraft>(initial ?? {
    name: '', emoji: EMOJIS[0], repeat: { kind: 'weekdays', days: [] }, startDay: today,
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
        <div className="flex flex-wrap gap-1.5">
          {EMOJIS.map((e) => (
            <button key={e} type="button" aria-pressed={d.emoji === e} aria-label={`Icona ${e}`} onClick={() => set({ emoji: e })}
              className={cn('flex size-11 cursor-pointer items-center justify-center rounded-xl border text-[22px]',
                d.emoji === e ? 'border-pri bg-tint' : 'border-line bg-field')}>{e}</button>
          ))}
        </div>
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
            <div className="flex flex-wrap gap-2">
              {people.map((p) => {
                const pos = d.people.findIndex((x) => x.id === p.id)
                const on = pos >= 0
                return (
                  <button key={p.id} type="button" aria-pressed={on} onClick={() => togglePerson(p)}
                    className={cn('flex h-10 cursor-pointer items-center gap-2 rounded-full border pl-1.5 pr-3.5 text-[14px] font-semibold',
                      on ? 'border-pri bg-tint text-tintink' : 'border-line bg-field text-mute')}>
                    {on && d.order === 'round_robin'
                      ? <span className="flex size-[22px] items-center justify-center rounded-full text-[12px] font-bold" style={{ background: p.color, color: textOn(p.color) }}>{pos + 1}</span>
                      : <Mini p={p} />}
                    {p.id === me ? 'Io' : p.name}
                  </button>
                )
              })}
            </div>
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

export function StatsView({ period, setPeriod, stats, neglected, me, showPoints }: {
  period: 'week' | 'month'; setPeriod: (p: 'week' | 'month') => void
  stats: PersonStats[]; neglected: NeglectedChore[]; me: string; showPoints: boolean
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

      <section className="flex flex-col gap-2">
        <SectionTitle tone="accent">Più trascurate</SectionTitle>
        {neglected.length ? (
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-card">
            {neglected.map((n) => (
              <li key={n.name} className="flex items-center gap-3 px-4 py-3">
                <Emoji e={n.emoji} size={36} />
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
