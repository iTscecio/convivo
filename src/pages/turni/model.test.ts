import { describe, expect, it } from 'vitest'
import { addDays, effectiveStatus, freeByDay, fromRecurrence, groupForToday, isoWeekday, modeLabel, rankStats, repeatLabel, toRecurrence, type Occ, type Person, type RepeatRule } from './model'

const A: Person = { id: 'a', name: 'Alessio', initials: 'AC', color: '#C4633F' }
const G: Person = { id: 'g', name: 'Giulia', initials: 'GR', color: '#2F6F86' }
const occ = (id: string, day: string, assignee: Person | null, status: Occ['status'] = 'todo'): Occ =>
  ({ id, choreId: 'c', name: id, emoji: '🧽', day, status, assignee, locked: false, points: 1, wasMissed: false })

describe('turni', () => {
  it('ripetizione: testo', () => {
    expect(repeatLabel({ kind: 'weekdays', days: [4, 1] })).toBe('Lun, Gio')
    expect(repeatLabel({ kind: 'weekdays', days: [1, 2, 3, 4, 5, 6, 7] })).toBe('Ogni giorno')
    expect(repeatLabel({ kind: 'every', n: 3, unit: 'days' })).toBe('Ogni 3 giorni')
    expect(repeatLabel({ kind: 'every', n: 1, unit: 'weeks' })).toBe('Ogni settimana')
  })
  it('ripetizione: andata e ritorno dal database', () => {
    const rules: RepeatRule[] = [{ kind: 'weekdays', days: [2, 6] }, { kind: 'every', n: 3, unit: 'days' }, { kind: 'every', n: 2, unit: 'weeks' }]
    for (const r of rules) {
      expect(fromRecurrence(toRecurrence(r), '2026-12-16')).toEqual(r)
    }
  })
  it('modo di assegnare', () => {
    expect(modeLabel({ mode: 'free', period: 'week', order: 'balanced' })).toBe('Lista libera')
    expect(modeLabel({ mode: 'rotation', period: 'week', order: 'balanced' })).toBe('Giro a settimana · equilibrato')
  })
  it('date', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(isoWeekday('2026-12-20')).toBe(7)
    expect(isoWeekday('2026-12-14')).toBe(1)
  })
  it('un turno da fare del giorno prima è Non fatto', () => {
    expect(effectiveStatus({ status: 'todo', day: '2026-12-15' }, '2026-12-16')).toBe('missed')
    expect(effectiveStatus({ status: 'done', day: '2026-12-15' }, '2026-12-16')).toBe('done')
    expect(effectiveStatus({ status: 'todo', day: '2026-12-16' }, '2026-12-16')).toBe('todo')
  })
  it('scheda Oggi: gruppi', () => {
    const t = '2026-12-16'
    const all = [occ('ieri', '2026-12-15', A), occ('libero', t, null), occ('suo', t, G), occ('mio', t, A), occ('fatto', t, A, 'done'),
      occ('lontano', addDays(t, 10), A), occ('vecchio', '2026-12-10', G, 'done')]
    const g = groupForToday(all, t, { me: 'a' })
    expect(g.missed.map((o) => o.id)).toEqual(['ieri'])
    expect(g.free.map((o) => o.id)).toEqual(['libero'])
    expect(g.days).toHaveLength(1)
    expect(g.days[0].items.map((o) => o.id)).toEqual(['mio', 'suo', 'fatto'])
    expect(groupForToday(all, t, { me: 'g' }).days[0].items[0].id).toBe('suo')
    const mine = groupForToday(all, t, { onlyMine: 'g' })
    expect(mine.missed).toHaveLength(0)
    expect(mine.free.map((o) => o.id)).toEqual(['libero'])
    expect(mine.days[0].items.map((o) => o.id)).toEqual(['suo'])
  })
  it('Non fatti: i turni liberi scaduti senza nessuno non ci sono', () => {
    const t = '2026-12-16'
    const g = groupForToday([occ('libero-ieri', '2026-12-15', null), occ('mio-ieri', '2026-12-15', A)], t)
    expect(g.missed.map((o) => o.id)).toEqual(['mio-ieri'])
    expect(g.free).toHaveLength(0)
  })
  it('Da prendere: solo i prossimi 3 giorni', () => {
    const t = '2026-12-16'
    const all = [occ('l1', t, null), occ('l2', addDays(t, 2), null), occ('l3', addDays(t, 3), null), occ('l4', addDays(t, 20), null)]
    const g = groupForToday(all, t, { freeDays: 3 })
    expect(g.free.map((o) => o.id)).toEqual(['l1', 'l2'])
    expect(g.freeMore).toBe(2)
    expect(freeByDay(all, t).map((d) => d.day)).toEqual([t, addDays(t, 2), addDays(t, 3), addDays(t, 20)])
  })
  it('classifica', () => {
    const r = rankStats([{ person: A, done: 5, missed: 0, points: 9 }, { person: G, done: 4, missed: 1, points: 10 }])
    expect(r[0].person.id).toBe('g')
  })
})
