// Lettura e scrittura dei turni su Supabase.
import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { fullName, initials } from '../../lib/utils'
import { addDays, fromRecurrence, type Chore, type NeglectedChore, type Occ, type OccStatus, type Person, type PersonStats } from './model'

/** Giorno AAAA-MM-GG di un istante nel fuso della casa. */
export function dayIn(tz: string, d: Date | string = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d))
  } catch {
    return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d))
  }
}

/** Inizio del giorno (mezzanotte del dispositivo) come istante ISO, con un margine di un giorno. */
function rangeIso(day: string, pad: number): string {
  const [y, m, d] = addDays(day, pad).split('-').map(Number)
  return new Date(y, m - 1, d).toISOString()
}

export function usePeople(hid: string) {
  return useQuery({
    queryKey: ['people', hid],
    queryFn: async (): Promise<(Person & { role: string })[]> => {
      const { data: m, error } = await supabase.from('household_members').select('user_id, role, color').eq('household_id', hid).order('joined_at')
      if (error) throw error
      const { data: p, error: e2 } = await supabase.from('profiles').select('id, first_name, last_name, email').in('id', m.map((x) => x.user_id))
      if (e2) throw e2
      return m.map((x) => {
        const pr = p.find((y) => y.id === x.user_id)
        return {
          id: x.user_id, role: x.role, color: x.color,
          name: pr?.first_name?.trim() || fullName(pr?.first_name, pr?.last_name, pr?.email),
          initials: initials(pr?.first_name, pr?.last_name, pr?.email),
        }
      })
    },
  })
}

export function useOccurrences(hid: string, tz: string, today: string, people: Person[] | undefined) {
  return useQuery({
    queryKey: ['chore_occ', hid, today],
    enabled: !!people,
    queryFn: async (): Promise<Occ[]> => {
      const { data, error } = await supabase.from('chore_occurrences')
        .select('id, chore_id, scheduled_at, status, assignee_id, is_manual_assignment, missed_at, chore:chores(name, icon, points)')
        .eq('household_id', hid)
        .gte('scheduled_at', rangeIso(today, -8))
        .lt('scheduled_at', rangeIso(today, 9))
        .order('scheduled_at')
      if (error) throw error
      return data.map((r) => {
        const status: OccStatus = r.status === 'done' ? 'done' : r.status === 'skipped' ? 'missed' : 'todo'
        return {
          id: r.id, choreId: r.chore_id, name: r.chore?.name ?? '', emoji: r.chore?.icon ?? '🧽',
          day: dayIn(tz, r.scheduled_at), status,
          assignee: people!.find((p) => p.id === r.assignee_id) ?? null,
          locked: r.is_manual_assignment, points: r.chore?.points ?? 0, wasMissed: !!r.missed_at,
        }
      })
    },
  })
}

/** Tutti i turni liberi dei prossimi 60 giorni (pagina Mostra tutti). */
export function useFreeOccurrences(hid: string, tz: string, today: string, people: Person[] | undefined) {
  return useQuery({
    queryKey: ['chore_free', hid, today],
    enabled: !!people,
    queryFn: async (): Promise<Occ[]> => {
      const { data, error } = await supabase.from('chore_occurrences')
        .select('id, chore_id, scheduled_at, status, assignee_id, is_manual_assignment, missed_at, chore:chores(name, icon, points)')
        .eq('household_id', hid).is('assignee_id', null).in('status', ['todo', 'reassigned'])
        .gte('scheduled_at', rangeIso(today, 0))
        .lt('scheduled_at', rangeIso(today, 61))
        .order('scheduled_at')
      if (error) throw error
      return data.map((r) => ({
        id: r.id, choreId: r.chore_id, name: r.chore?.name ?? '', emoji: r.chore?.icon ?? '🧽',
        day: dayIn(tz, r.scheduled_at), status: 'todo' as OccStatus, assignee: null,
        locked: r.is_manual_assignment, points: r.chore?.points ?? 0, wasMissed: !!r.missed_at,
      }))
    },
  })
}

export function useChores(hid: string, tz: string, people: Person[] | undefined) {
  return useQuery({
    queryKey: ['chores', hid],
    enabled: !!people,
    queryFn: async (): Promise<Chore[]> => {
      const { data, error } = await supabase.from('chores')
        .select('id, name, icon, points, starts_at, recurrence, assign_mode, rotation_period, rotation_mode, chore_rotation_members(user_id, position)')
        .eq('household_id', hid).eq('is_active', true).order('created_at')
      if (error) throw error
      return data.map((c) => {
        const startDay = dayIn(tz, c.starts_at)
        const members = [...(c.chore_rotation_members ?? [])].sort((a, b) => a.position - b.position)
        return {
          id: c.id, name: c.name, emoji: c.icon, points: c.points, startDay,
          repeat: fromRecurrence(c.recurrence, startDay),
          mode: c.assign_mode === 'free' ? 'free' : 'rotation',
          period: c.rotation_period === 'week' ? 'week' : 'occurrence',
          order: c.rotation_mode === 'balanced' ? 'balanced' : 'round_robin',
          people: members.map((m) => people!.find((p) => p.id === m.user_id)).filter((p): p is Person => !!p),
        }
      })
    },
  })
}

export function useStats(hid: string, from: string, to: string, people: Person[] | undefined) {
  return useQuery({
    queryKey: ['chore_stats', hid, from, to],
    enabled: !!people,
    queryFn: async (): Promise<{ stats: PersonStats[]; neglected: NeglectedChore[] }> => {
      const { data, error } = await supabase.rpc('get_chore_stats', { p_household_id: hid, p_from: from, p_to: to })
      if (error) throw error
      const d = (data ?? {}) as { people?: { user_id: string; done: number; missed: number; points: number }[]; neglected?: { name: string; icon: string; missed: number; left_free: number }[] }
      return {
        stats: (d.people ?? []).flatMap((s) => {
          const person = people!.find((p) => p.id === s.user_id)
          return person ? [{ person, done: Number(s.done), missed: Number(s.missed), points: Number(s.points) }] : []
        }),
        neglected: (d.neglected ?? []).map((n) => ({ name: n.name, emoji: n.icon, missed: Number(n.missed), leftFree: Number(n.left_free) })),
      }
    },
  })
}

/** Aggiorna la pagina quando qualcun altro della casa cambia un turno. */
export function useLiveChores(hid: string) {
  const qc = useQueryClient()
  useEffect(() => {
    const ch = supabase.channel(`turni-${hid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chore_occurrences', filter: `household_id=eq.${hid}` }, () => {
        qc.invalidateQueries({ queryKey: ['chore_occ', hid] })
        qc.invalidateQueries({ queryKey: ['chore_free', hid] })
        qc.invalidateQueries({ queryKey: ['summary', hid] })
        qc.invalidateQueries({ queryKey: ['my_chores', hid] })
      })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [hid, qc])
}

/** Per il riquadro in home: i miei turni da fare oggi e quelli liberi nei prossimi 7 giorni. */
export function useMyChoresToday(hid: string, tz: string, userId: string) {
  const today = dayIn(tz)
  return useQuery({
    queryKey: ['my_chores', hid, today],
    queryFn: async () => {
      const { data, error } = await supabase.from('chore_occurrences')
        .select('scheduled_at, status, assignee_id')
        .eq('household_id', hid)
        .in('status', ['todo', 'reassigned', 'in_progress'])
        .gte('scheduled_at', rangeIso(today, -1))
        .lt('scheduled_at', rangeIso(today, 8))
      if (error) throw error
      const rows = data.map((r) => ({ ...r, day: dayIn(tz, r.scheduled_at) }))
      return {
        mine: rows.filter((r) => r.day === today && r.assignee_id === userId).length,
        free: rows.filter((r) => r.day >= today && r.day <= addDays(today, 6) && !r.assignee_id).length,
      }
    },
  })
}

export type Streak = { userId: string; current: number; best: number; total: number; badges: string[] }

export function useStreaks(hid: string) {
  return useQuery({
    queryKey: ['chore_streaks', hid],
    queryFn: async (): Promise<Streak[]> => {
      const { data, error } = await supabase.rpc('get_chore_streaks', { p_household_id: hid })
      if (error) throw error
      return ((data ?? []) as { user_id: string; current: number; best: number; total: number; badges: string[] }[])
        .map((s) => ({ userId: s.user_id, current: Number(s.current), best: Number(s.best), total: Number(s.total), badges: s.badges ?? [] }))
    },
  })
}

/** Traguardi nuovi rispetto a quelli già festeggiati su questo telefono. */
export function newBadges(hid: string, userId: string, badges: string[]): string[] {
  const key = `convivo.traguardi.${hid}.${userId}`
  try {
    const raw = localStorage.getItem(key)
    localStorage.setItem(key, JSON.stringify(badges))
    if (raw === null) return [] // prima volta: niente festa per quelli vecchi
    const seen = new Set(JSON.parse(raw) as string[])
    return badges.filter((b) => !seen.has(b))
  } catch {
    return []
  }
}
