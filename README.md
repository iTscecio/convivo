# Convivo

Gestionale della casa condivisa per famiglie, coppie e conviventi. Interfaccia in italiano, **solo tema scuro** (palette Mediterraneo).

Versione: **0.1.5 – Scambi, promemoria e icone** (scambi di turni, notifiche sul telefono, icone disegnate).

Prova dell'app vera prima di pubblicare: `npm run build && npx vite preview --port 4174 &` poi `npm run prova`.

## Tecnologie

Vite · React 19 · TypeScript · Tailwind CSS v4 · React Router 7 · TanStack Query · Lucide · Supabase (database, accesso, file, tempo reale) · PWA (vite-plugin-pwa) · hosting su Cloudflare Workers (file statici).

## Avvio in locale

```
npm install
npm run dev        # http://localhost:5173
npm test           # prove automatiche
npm run build      # controlla i tipi e crea dist/
```

Indirizzo e chiave pubblica di Supabase sono già nel codice (`src/lib/config.ts`); si possono sostituire con `.env.local` (vedi `.env.example`).

## Struttura

```
src/
  lib/          supabase, accesso (Google), casa attiva, utilità, installazione PWA
  components/   barra in alto, logo, scelta colore, componenti base (ui/)
  pages/        Accesso, Crea casa, Accetta invito, Home, Cerca, Notifiche, sezioni «In arrivo»
  pages/turni/  Gestione turni: modello (provato), dati Supabase, schermate
  pages/settings/  Profilo, Casa, Membri e inviti, Punti nei turni, Installa
  types/database.ts   tipi generati dal database
supabase/       migrazioni SQL (già applicate al progetto Supabase di Francoforte) e test SQL (`tests/apply.sh`, poi `10_…`, `20_turni.sql`, `30_minorenni.sql`, `40_permessi_serie.sql`, `50_scambi_promemoria.sql`, `60_inviti.sql`)
public/icons/   icone e favicon
wrangler.jsonc  pubblicazione su Cloudflare
```

## Regole per il sito (come Flunora)

- Niente zoom: viewport senza ridimensionamento, `touch-action: manipulation`, pizzico bloccato su Safari. I campi hanno almeno 16px, altrimenti iPhone ingrandisce quando li tocchi.
- Solo tema scuro, tema «Blu profondo» (colori in `src/index.css`, presi dall'icona). L'icona è la «Casetta 3D di carta» scelta da Alessio il 15/12: il disegno sta in `tools/icona.py`, che rigenera tutte le misure con `python3 tools/icona.py`.
- Testi brevi e semplici, una frase al massimo sotto ogni cosa, niente virgolette «» intorno ai nomi.
- Ogni versione ha le sue note in Impostazioni › Novità (`src/lib/releases.ts`); i dettagli tecnici vanno in `CHANGELOG.md`. Il numero di versione è in `package.json`.
- Errori e avvisi finiscono in Impostazioni › Log, solo sul dispositivo e senza dati personali.
- Dopo una pubblicazione: aspettare qualche minuto, poi chiudere e riaprire l'app.

## Supabase

Progetto `sqbaiarkvquqtvpfisqd` (Francoforte). Accesso solo con Google. In *Authentication → URL Configuration* devono esserci il Site URL e gli indirizzi di ritorno del sito (`http://localhost:5173/**` e, dopo la pubblicazione, `https://<indirizzo del sito>/**`).

## Pubblicazione su Cloudflare

Cloudflare → Workers & Pages → Create → Import a repository → `iTscecio/convivo`.
Comando di build `npm run build`, comando di deploy `npx wrangler deploy`. Dopo, aggiungere l'indirizzo del sito in Google Cloud (Authorized JavaScript origins) e in Supabase (URL Configuration).
