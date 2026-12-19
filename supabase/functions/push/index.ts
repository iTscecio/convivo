// Convivo · funzione push: manda le notifiche sul telefono.
// La chiama il database (pg_net) con il segreto, ogni 5 minuti e subito per turni ricevuti e scambi.
// Con il token di un utente e { test: true } manda una prova a quell'utente.
import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

type Job = { endpoint: string; p256dh: string; auth: string; title: string; body: string; url: string; tag: string }

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: cfg, error: cfgErr } = await sb.rpc('push_config')
  if (cfgErr || !cfg?.private) return new Response('config', { status: 500, headers: cors })
  webpush.setVapidDetails('https://convivo.cecio.workers.dev', cfg.public, cfg.private)

  let jobs: Job[] = []
  if (req.headers.get('x-convivo-secret') === cfg.secret) {
    const { data, error } = await sb.rpc('push_jobs')
    if (error) return new Response('jobs', { status: 500, headers: cors })
    jobs = (data ?? []) as Job[]
  } else {
    // prova chiesta dall'app: solo verso i telefoni di chi la chiede
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: u } = await sb.auth.getUser(token)
    const body = await req.json().catch(() => ({}))
    if (!u?.user || !body?.test) return new Response('no', { status: 401, headers: cors })
    const { data: subs } = await sb.from('push_subscriptions').select('endpoint, p256dh, auth_key').eq('user_id', u.user.id)
    jobs = (subs ?? []).map((s) => ({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth_key,
      title: 'Prova riuscita', body: 'Le notifiche di Convivo arrivano su questo telefono.', url: '/impostazioni/notifiche', tag: 'prova' }))
  }

  let sent = 0
  await Promise.all(jobs.map(async (j) => {
    try {
      await webpush.sendNotification({ endpoint: j.endpoint, keys: { p256dh: j.p256dh, auth: j.auth } },
        JSON.stringify({ title: j.title, body: j.body, url: j.url, tag: j.tag }), { TTL: 3600 })
      sent++
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) await sb.rpc('push_forget', { p_endpoint: j.endpoint })
    }
  }))
  return new Response(JSON.stringify({ sent, total: jobs.length }), { headers: { ...cors, 'Content-Type': 'application/json' } })
})
