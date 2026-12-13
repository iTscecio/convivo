# Convivo

Gestionale della casa condivisa per famiglie, coppie e conviventi. Interfaccia in italiano, **solo tema scuro** (palette Mediterraneo).

Versione in sviluppo: **0.1.0 – Fondamenta e home** (accesso con Google, creazione della casa, inviti via link, home a 6 riquadri, Impostazioni, app installabile).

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
  pages/settings/  Profilo, Casa, Membri e inviti, Punti nei turni, Installa
  types/database.ts   tipi generati dal database
supabase/       migrazioni SQL (già applicate al progetto Supabase di Francoforte) e test SQL
public/icons/   icone e favicon
wrangler.jsonc  pubblicazione su Cloudflare
```

## Supabase

Progetto `sqbaiarkvquqtvpfisqd` (Francoforte). Accesso solo con Google. In *Authentication → URL Configuration* devono esserci il Site URL e gli indirizzi di ritorno del sito (`http://localhost:5173/**` e, dopo la pubblicazione, `https://<indirizzo del sito>/**`).

## Pubblicazione su Cloudflare

Cloudflare → Workers & Pages → Create → Import a repository → `iTscecio/convivo`.
Comando di build `npm run build`, comando di deploy `npx wrangler deploy`. Dopo, aggiungere l'indirizzo del sito in Google Cloud (Authorized JavaScript origins) e in Supabase (URL Configuration).
