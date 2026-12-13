// Novità per chi usa l'app (Impostazioni › Novità). I dettagli tecnici stanno in CHANGELOG.md.
export type Release = { version: string; date: string; items: string[] }

export const RELEASES: Release[] = [
  {
    version: '0.1.0',
    date: '2026-12-13',
    items: [
      'Accesso con Google',
      'Crea la tua casa e invita le altre persone con un link',
      'Home con Dashboard e le quattro aree della casa',
      'Impostazioni: profilo, casa, membri, punti nei turni',
      'Si installa sul telefono come un’app',
    ],
  },
]

const SEEN = 'convivo.novita.viste'

const cmp = (a: string, b: string) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0)
  return 0
}

/** Versioni non ancora viste. Al primo avvio non mostra niente: si parte dalla versione attuale. */
export function unseenReleases(current = __APP_VERSION__): Release[] {
  let seen: string | null = null
  try { seen = localStorage.getItem(SEEN) } catch { return [] }
  if (!seen) { markReleasesSeen(current); return [] }
  return RELEASES.filter((r) => cmp(r.version, seen!) > 0 && cmp(r.version, current) <= 0)
}

export function markReleasesSeen(current = __APP_VERSION__) {
  try { localStorage.setItem(SEEN, current) } catch { /* niente */ }
}

export const releaseDate = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))
