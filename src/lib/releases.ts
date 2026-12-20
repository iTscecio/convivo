// Novità per chi usa l'app (Impostazioni › Novità). I dettagli tecnici stanno in CHANGELOG.md.
export type Release = { version: string; date: string; items: string[] }

export const RELEASES: Release[] = [
  {
    version: '0.1.5',
    date: '2026-12-19',
    items: [
      'Proponi uno scambio di turni, o chiedi a qualcuno di prendersi il tuo',
      'Promemoria sul telefono: mattina, sera, turno ricevuto e scambi, in Impostazioni › Notifiche',
      'Nuove icone disegnate per le faccende, divise per stanza',
      'Un link di invito vale per tutte le persone a cui lo mandi',
      'Risolto un bug per cui Estrai e Sposta non si aprivano (bug #003)',
      'Risolto un bug per cui il nome della casa in home veniva tagliato (bug #004)',
    ],
  },
  {
    version: '0.1.4',
    date: '2026-12-19',
    items: [
      'Estrai a sorte chi fa una faccenda',
      'Serie di giorni e traguardi nelle Statistiche, con festa quando ne raggiungi uno',
      'L’ordine del giro si cambia trascinando le persone',
      'Solo gli amministratori possono segnare come fatti i turni degli altri',
      'Lo schermo sotto resta fermo quando si apre un pannello',
      'Risolto un bug per cui Prendo io e il giorno si sovrapponevano sui turni non fatti (bug #002)',
      'Risolto un bug per cui prima dell’ingresso si vedeva il caricamento (bug #001)',
    ],
  },
  {
    version: '0.1.3',
    date: '2026-12-16',
    items: [
      'Animazione d’ingresso con il benvenuto nella tua casa',
      'Animazioni più morbide in tutta l’app e coriandoli quando completi un turno',
      'Tocca il nome della casa per una frase, tocca l’icona per farla vibrare',
      'Da prendere mostra i prossimi 3 giorni, con Mostra tutti per l’elenco completo',
      'Gli amministratori possono segnare chi è minorenne: non vede bollette, spese e documenti',
    ],
  },
  {
    version: '0.1.2',
    date: '2026-12-16',
    items: [
      'Nuova sezione Turni: faccende che si ripetono nei giorni scelti o ogni tot giorni o settimane',
      'Ogni faccenda gira da sola tra le persone, a ogni volta o a settimana, oppure resta in una lista libera da cui ognuno si prende i turni',
      'Gli amministratori possono dare un turno a un’altra persona',
      'Un turno non segnato entro la sua giornata diventa Non fatto e si può spostare a un altro giorno',
      'Statistiche con punti, classifica della settimana e del mese e faccende più trascurate',
      'Il riquadro Turni in home mostra i tuoi turni di oggi',
    ],
  },
  {
    version: '0.1.1',
    date: '2026-12-15',
    items: [
      'Home più pulita: in alto solo l’icona, la ricerca, le notifiche e le impostazioni',
      'Il profilo si apre dalle Impostazioni',
      'Il nome della casa sotto il saluto',
      'Riquadri con il numero in grande e più spazio tra uno e l’altro',
      'Niente più barra di scorrimento a destra',
    ],
  },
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
