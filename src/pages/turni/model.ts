// Modelli e calcoli della sezione Turni (indipendenti da Supabase, così si provano).

export type Person = { id: string; name: string; initials: string; color: string }

export type OccStatus = 'todo' | 'done' | 'missed'

export type Occ = {
  id: string
  choreId: string
  name: string
  emoji: string
  /** Giorno locale, AAAA-MM-GG */
  day: string
  status: OccStatus
  assignee: Person | null
  /** Assegnato a mano: il giro non lo cambia */
  locked: boolean
  points: number
  /** Era già finito in Non fatto ed è stato spostato */
  wasMissed: boolean
}

export type RepeatRule =
  | { kind: 'weekdays'; days: number[] } // 1 = lunedì … 7 = domenica
  | { kind: 'every'; n: number; unit: 'days' | 'weeks' }

export type AssignMode = 'rotation' | 'free'
export type RotationPeriod = 'occurrence' | 'week'
export type RotationOrder = 'round_robin' | 'balanced'

export type Chore = {
  id: string
  name: string
  emoji: string
  repeat: RepeatRule
  startDay: string
  mode: AssignMode
  period: RotationPeriod
  order: RotationOrder
  people: Person[]
  points: number
}

export type PersonStats = { person: Person; done: number; missed: number; points: number }
export type NeglectedChore = { name: string; emoji: string; missed: number; leftFree: number }

export const WEEKDAYS_SHORT = ['L', 'M', 'M', 'G', 'V', 'S', 'D']
const WEEKDAY_NAMES = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']

export function repeatLabel(r: RepeatRule): string {
  if (r.kind === 'weekdays') {
    const d = [...r.days].sort()
    if (d.length === 7) return 'Ogni giorno'
    return d.map((x) => WEEKDAY_NAMES[x - 1]).join(', ')
  }
  if (r.n === 1) return r.unit === 'days' ? 'Ogni giorno' : 'Ogni settimana'
  return `Ogni ${r.n} ${r.unit === 'days' ? 'giorni' : 'settimane'}`
}

export function modeLabel(c: Pick<Chore, 'mode' | 'period' | 'order'>): string {
  if (c.mode === 'free') return 'Lista libera'
  return `Giro ${c.period === 'week' ? 'a settimana' : 'a ogni volta'} · ${c.order === 'balanced' ? 'equilibrato' : 'a turno'}`
}

/** Regola salvata nel database (jsonb recurrence). */
export function toRecurrence(r: RepeatRule): Record<string, unknown> {
  if (r.kind === 'weekdays') return { freq: 'weekly', interval: 1, by_weekday: [...r.days].sort() }
  return { freq: r.unit === 'days' ? 'daily' : 'weekly', interval: r.n }
}

export function fromRecurrence(rec: unknown, startDay: string): RepeatRule {
  const r = (rec ?? {}) as { freq?: string; interval?: number; by_weekday?: number[] }
  const n = Number(r.interval ?? 1)
  if (r.freq === 'weekly' && Array.isArray(r.by_weekday) && r.by_weekday.length && n === 1) {
    return { kind: 'weekdays', days: r.by_weekday.map(Number) }
  }
  if (r.freq === 'weekly') return { kind: 'every', n, unit: 'weeks' }
  if (r.freq === 'daily') return { kind: 'every', n, unit: 'days' }
  return { kind: 'weekdays', days: [isoWeekday(startDay)] }
}

// ---------- Date (giorni locali AAAA-MM-GG) ----------

export function dayKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const g = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${g}`
}

export function parseDay(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(s: string, n: number): string {
  const d = parseDay(s)
  d.setDate(d.getDate() + n)
  return dayKey(d)
}

export function isoWeekday(s: string): number {
  const w = parseDay(s).getDay()
  return w === 0 ? 7 : w
}

export function dayTitle(day: string, today: string): string {
  if (day === today) return 'Oggi'
  if (day === addDays(today, 1)) return 'Domani'
  if (day === addDays(today, -1)) return 'Ieri'
  const s = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDay(day))
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function shortDay(day: string, today: string): string {
  if (day === today) return 'oggi'
  if (day === addDays(today, 1)) return 'domani'
  if (day === addDays(today, -1)) return 'ieri'
  return new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric' }).format(parseDay(day))
}

/** Un turno ancora da fare il cui giorno è passato è Non fatto (anche se il job notturno non è ancora passato). */
export function effectiveStatus(o: Pick<Occ, 'status' | 'day'>, today: string): OccStatus {
  if (o.status === 'todo' && o.day < today) return 'missed'
  return o.status
}

export type OggiGroups = {
  missed: Occ[]
  free: Occ[]
  /** Turni liberi oltre i giorni mostrati in Da prendere */
  freeMore: number
  days: { day: string; items: Occ[] }[]
}

/** Divide i turni per la scheda Oggi: non fatti, liberi da prendere, poi giorno per giorno. */
export function groupForToday(all: Occ[], today: string, opts: { onlyMine?: string; me?: string; daysAhead?: number; freeDays?: number } = {}): OggiGroups {
  const last = addDays(today, opts.daysAhead ?? 6)
  const missed: Occ[] = []
  const free: Occ[] = []
  let freeMore = 0
  const lastFree = opts.freeDays ? addDays(today, opts.freeDays - 1) : '9999-12-31'
  const byDay = new Map<string, Occ[]>()
  const sorted = [...all].sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name))
  for (const o of sorted) {
    const st = effectiveStatus(o, today)
    const mine = !opts.onlyMine || o.assignee?.id === opts.onlyMine
    if (st === 'missed') {
      // un turno libero scaduto senza nessuno non è di nessuno: resta solo nelle statistiche
      if (mine && o.assignee) missed.push({ ...o, status: 'missed' })
      continue
    }
    if (!o.assignee && st === 'todo' && o.day >= today) {
      if (o.day <= lastFree) free.push(o)
      else freeMore++
      continue
    }
    if (o.day < today || o.day > last) continue
    if (!mine) continue
    const list = byDay.get(o.day) ?? []
    list.push({ ...o, status: st })
    byDay.set(o.day, list)
  }
  // i miei per primi in ogni giorno, i fatti in fondo
  const days = [...byDay.entries()].map(([day, items]) => ({
    day,
    items: items.sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done')
      || Number(b.assignee?.id === opts.me) - Number(a.assignee?.id === opts.me)),
  }))
  return { missed, free, freeMore, days }
}

/** Classifica: prima i punti, poi i turni fatti. */
export function rankStats(s: PersonStats[]): PersonStats[] {
  return [...s].sort((a, b) => b.points - a.points || b.done - a.done || a.person.name.localeCompare(b.person.name))
}

/** Turni liberi raggruppati per giorno (pagina Mostra tutti). */
export function freeByDay(all: Occ[], today: string): { day: string; items: Occ[] }[] {
  const m = new Map<string, Occ[]>()
  for (const o of [...all].sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name))) {
    if (o.assignee || o.status !== 'todo' || o.day < today) continue
    m.set(o.day, [...(m.get(o.day) ?? []), o])
  }
  return [...m.entries()].map(([day, items]) => ({ day, items }))
}

export const BADGES: Record<string, { label: string; emoji: string }> = {
  turni_1: { label: 'Primo turno', emoji: '🌱' },
  turni_10: { label: '10 turni', emoji: '⭐' },
  turni_50: { label: '50 turni', emoji: '🏅' },
  turni_100: { label: '100 turni', emoji: '🏆' },
  serie_3: { label: '3 giorni di fila', emoji: '🔥' },
  serie_7: { label: 'Una settimana di fila', emoji: '💪' },
  serie_30: { label: 'Un mese di fila', emoji: '👑' },
}
