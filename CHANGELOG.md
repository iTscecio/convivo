# Changelog di Convivo

Dettagli tecnici di ogni versione. Le note per chi usa l'app stanno in `src/lib/releases.ts` (Impostazioni › Novità).

## 0.1.2 (16 dicembre 2026)
- IMPR-004: sezione Turni (`src/pages/turni/`): schede Oggi, Faccende, Statistiche; pannello del turno (fatto, prendo io, sposta, assegna); modulo faccenda; riquadro in home con i miei turni di oggi e quelli da prendere (`useMyChoresToday`). Aggiornamento in tempo reale su `chore_occurrences`.
- Migrazione `20261216000600_turni.sql` (applicata): `chores.assign_mode` (`rotation`/`free`) e `rotation_period` (`occurrence`/`week`); `chore_occurrences.missed_at` e `original_at`. Generatore riscritto (lista libera, giro a settimana a turno o equilibrato, non ricrea i turni spostati). Trigger: solo gli amministratori danno un turno ad altri, ognuno può prendersene uno; spostamento con data di origine. RPC `save_chore`, `move_chore_occurrence`, `archive_chore`, `get_chore_stats`. Job `job_mark_missed_chores` ogni ora (pg_cron `convivo-chores-missed`): i turni del giorno prima diventano Non fatto (`skipped`).
- Prove: `src/pages/turni/model.test.ts`, `supabase/tests/20_turni.sql`; aggiornato il test di riassegnazione in `10_behaviour_and_security.sql`.

## 0.1.1 (15 dicembre 2026)
- IMPR-009: `TopBar` con il solo logo a sinistra (tolti nome dell'app e nome della casa), senza bordo inferiore, con `pt-4` sopra la barra.
- IMPR-010: tolto l'`Avatar` dalla `TopBar`; il profilo resta in Impostazioni › Profilo.
- IMPR-011: nome della casa in un'etichetta (`House` di Lucide) sotto il saluto in `Home`.
- IMPR-012: `Tile` ridisegnato: icona piccola accanto al titolo, numero grande nel colore della sezione, riga sotto, etichetta solo per le bollette scadute. Spazio tra i riquadri `gap-5` (20px), `md:gap-6`.
- IMPR-013: barra di scorrimento nascosta (`scrollbar-width: none` e `::-webkit-scrollbar`).

## 0.1.0 (in lavorazione)
- IMPR-001: accesso solo con Google (Supabase Auth, PKCE). Nome e cognome copiati da `user_metadata` al primo accesso. Crea casa (`create_household`, fuso dal dispositivo, colore personale). Inviti via link (`create_invite`, `get_invite_preview`, `accept_invite`), annullabili, ruoli membro e amministratore.
- IMPR-002: home con Dashboard e 4 riquadri (numeri da `get_dashboard_summary`), ricerca (`global_search`), notifiche, Impostazioni (Profilo, Casa, Membri e inviti, Punti nei turni, Installa, Novità, Log). Solo tema scuro, tema «Blu profondo» (fondo #0E1730, carte #16244A, pulsanti #8FB0F5, accento corallo #F07A5E): colori tutti in `src/index.css`.
- IMPR-003: PWA installabile (vite-plugin-pwa, aggiornamento automatico). Icona «Casetta 3D di carta» (casetta isometrica crema, tetto corallo, finestra ambra su blu notte); `tools/icona.py` rigenera favicon, icone PWA, iPhone e maskable.
- Comportamento da app su iPhone, come Flunora: niente zoom (viewport senza ridimensionamento, `touch-action: manipulation`, blocco del pizzico con `gesturestart`/`gesturechange`), campi ad almeno 16px, niente selezione e menu di iOS su pulsanti e barre, margine per la barra in basso dell'iPhone, meta per l'installazione, animazioni spente con «Riduci movimento».
- Log degli errori solo sul dispositivo (`localStorage`, al massimo 200 righe, senza email né numeri lunghi) in Impostazioni › Log.
- Novità: pagina in Impostazioni e pannello automatico dopo un aggiornamento con le versioni non ancora viste (al primo avvio non compare).
