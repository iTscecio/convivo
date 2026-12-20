# Changelog di Convivo

Dettagli tecnici di ogni versione. Le note per chi usa l'app stanno in `src/lib/releases.ts` (Impostazioni › Novità).

## 0.1.5 (19 dicembre 2026)
- #003: `.anim-page` e `.anim-item` con `animation-fill-mode: backwards` (con `both` la trasformazione finale restava attiva e faceva da contenitore ai pannelli `fixed`, che finivano in fondo alla pagina); pannelli aperti con `Portal` su `document.body`.
- #004: `HouseChip` senza `max-w-[60%]`: il nome resta intero, si accorcia la frase.
- IMPR-026: `src/pages/turni/icons.tsx`, 72 icone lucide divise per stanza nei colori del tema, senza riquadro; `IconPicker` nel modulo; le emoji vecchie diventano chiavi (migrazione + `iconKey` nell'app).
- IMPR-021: tabella `chore_swaps` (sola lettura per i diretti interessati e gli amministratori), RPC `propose_swap`, `respond_swap`, `cancel_swap`, job `job_expire_swaps` (cron `convivo-swaps-expire`). L'assegnazione dello scambio passa il controllo del trigger con `convivo.swap` locale alla transazione. Nuovi tipi di notifica `chore_swap_request`/`chore_swap_response`. Nell'app: `SwapBanner` in Oggi, `SwapSheet` da Proponi scambio.
- IMPR-020: tabella `push_prefs`; `push_jobs()` (turni ricevuti a mano, scambi, mattina e sera all'ora scelta nel fuso della casa, una volta al giorno); chiavi VAPID e segreto nel vault (`convivo_vapid_public/private`, `convivo_push_secret`, `convivo_push_url`); `push_kick()` con pg_net, ogni 5 minuti (cron `convivo-push`) e subito dopo le notifiche interessate. Funzione Edge `push` (`supabase/functions/push`, web-push): con il segreto manda i lavori, con il token di un utente e `{test:true}` manda una prova. Service worker: `public/push-sw.js` via `workbox.importScripts`. Pagina Impostazioni › Notifiche.
- Migrazione `20261219000900_scambi_promemoria_icone.sql` (applicata). Test `supabase/tests/50_scambi_promemoria.sql`.
- IMPR-027 (correzione del 20/12): link di invito per più persone. Migrazione `20261220001000_inviti_multipli.sql` (applicata): `household_invites.uses`; `accept_invite` accetta più persone con lo stesso link senza email (gli inviti con email restano monouso), non fallisce se si è già in casa, conta gli ingressi; `get_invite_preview` di conseguenza. In Membri e inviti, Link attivi con il numero di persone entrate. Test `supabase/tests/60_inviti.sql`.
- Prova dell'app vera: `tools/prove/prova_app.py` (`npm run prova` dopo `npm run build` e `npx vite preview --port 4174`), con Supabase simulato e controlli su pannelli, scorrimento bloccato, Estrai, scambi, icone, notifiche.

## 0.1.4 (19 dicembre 2026)
- #002: `groupForToday` non mette in Non fatti i turni liberi scaduti senza assegnatario (restano nelle statistiche come rimasti liberi); sulle carte Non fatto solo Sposta, niente Prendo io.
- IMPR-018: migrazione `20261219000800_turni_permessi_serie.sql` (applicata). `chore_occurrence_before_update`: Fatto/da fare solo sul proprio turno o da amministratore (42501); `completed_by` = assegnatario del turno (o chi segna, se era libero). Nell'app il cerchio e il tasto Fatto compaiono solo sui propri turni, o su tutti per gli amministratori.
- #001: l'ingresso parte da `App` all'avvio, prima di caricare sessione e casa, con il nome salvato in `localStorage` (`convivo.casa`, `rememberHouse`) e solo se c'è una sessione salvata; le Novità aspettano la fine dell'ingresso (`SplashOn`).
- IMPR-024: `PeopleOrder` nel modulo faccenda, riordino a trascinamento con pointer events (dito e mouse) e frecce da tastiera sulla maniglia.
- IMPR-022: RPC `get_chore_streaks` (serie attuale, record, totale, traguardi `turni_1/10/50/100`, `serie_3/7/30`); sezione Serie e traguardi in Statistiche; `Celebration` con coriandoli per i traguardi nuovi (già visti in `localStorage`, la prima volta senza festa).
- IMPR-019: `ExtractSheet` (solo amministratori): faccenda → prossimo turno da fare → persone da escludere → estrazione animata con `crypto.getRandomValues` → assegnazione.
- `useScrollLock` (`src/lib/scrollLock.ts`): lo schermo sotto non scorre con pannelli, Estrai, festa, Novità e ingresso aperti.
- Test: `supabase/tests/40_permessi_serie.sql`, nuovi casi in `model.test.ts`.

## 0.1.3 (16 dicembre 2026)
- IMPR-016: `household_members.is_minor` (migrazione `20261216000700_minorenni.sql`, applicata). Solo gli amministratori lo cambiano (trigger `guard_minor_flag`); un minorenne non può essere amministratore (vincolo). `can_see_money(hid)` usata nelle policy di `bills`, `bill_series`, `bill_payments`, `documents`, `document_links` e dei file `household-files`. `get_agenda`, `global_search`, `get_dashboard_summary` diventano filtri sulle versioni `*_full` (non chiamabili dall'app); `get_expense_stats` vietata ai minorenni; `notify` non manda bollette e documenti ai minorenni. Interruttore Minorenne in Membri e inviti; in home niente «da pagare» per i minorenni. Test `supabase/tests/30_minorenni.sql`.
- IMPR-014: Da prendere solo per oggi e i 2 giorni dopo (`groupForToday` con `freeDays`); Mostra tutti apre `/turni/da-prendere` con i turni liberi dei prossimi 60 giorni (`useFreeOccurrences`, `FreeAllView`).
- IMPR-015: animazioni in `src/index.css` (`anim-page` sul cambio pagina, `anim-item` a cascata, `anim-sheet`, `anim-pop`, `anim-glow`) e `src/lib/motion.ts` (coriandoli al Fatto, `navigator.vibrate` dove c'è). `HouseChip` con frase a destra del nome della casa, `LogoButton` che vibra. Tutto spento con Riduci movimento.
- IMPR-017: `Splash` variante Battito a ogni avvio dell'app (non al cambio pagina), 3,1 s, si salta con un tocco; con Riduci movimento solo la scritta.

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
