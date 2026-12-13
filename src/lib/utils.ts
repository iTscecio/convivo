import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export const cn = (...v: ClassValue[]) => twMerge(clsx(v))

/** Colori che ogni persona può scegliere in casa (contrasto verificato sul fondo scuro). */
export const MEMBER_COLORS = [
  { name: 'Terracotta', hex: '#C4633F' },
  { name: 'Mare', hex: '#2F6F86' },
  { name: 'Ocra', hex: '#C8961F' },
  { name: 'Oliva', hex: '#6F7F2C' },
  { name: 'Prugna', hex: '#8A4677' },
  { name: 'Lavanda', hex: '#7C8DB5' },
] as const

export function initials(first?: string | null, last?: string | null, email?: string | null): string {
  const a = (first ?? '').trim()
  const b = (last ?? '').trim()
  if (a || b) return ((a[0] ?? '') + (b[0] ?? '')).toUpperCase() || a.slice(0, 2).toUpperCase()
  return (email ?? '?').slice(0, 2).toUpperCase()
}

export function fullName(first?: string | null, last?: string | null, email?: string | null): string {
  const n = `${first ?? ''} ${last ?? ''}`.trim()
  return n || email || 'Senza nome'
}

/** Nome e cognome dai dati dell'account Google. */
export function namesFromMetadata(meta: Record<string, unknown> | undefined): { first: string; last: string } {
  const s = (k: string) => (typeof meta?.[k] === 'string' ? (meta[k] as string).trim() : '')
  const first = s('given_name')
  const last = s('family_name')
  if (first || last) return { first, last }
  const full = s('full_name') || s('name')
  if (!full) return { first: '', last: '' }
  const parts = full.split(/\s+/)
  return { first: parts[0], last: parts.slice(1).join(' ') }
}

export function greeting(d = new Date()): string {
  const h = d.getHours()
  if (h >= 5 && h < 13) return 'Buongiorno'
  if (h >= 13 && h < 18) return 'Buon pomeriggio'
  return 'Buonasera'
}

export function todayLabel(d = new Date()): string {
  const s = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }).format(d)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function inviteLink(origin: string, token: string): string {
  return `${origin.replace(/\/$/, '')}/invito/${token}`
}

export function euro(n: number): string {
  return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n)
}

export function daysLeft(iso: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 86_400_000))
}

export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Rome'
  } catch {
    return 'Europe/Rome'
  }
}

/** Solo percorsi interni, per evitare redirect verso altri siti. */
export function safeNext(v: string | null | undefined): string {
  return v && v.startsWith('/') && !v.startsWith('//') ? v : '/'
}
