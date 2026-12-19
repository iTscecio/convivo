import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, ErrorNote } from '../../components/ui'
import { useHousehold } from '../../lib/household'
import { errorText } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { disablePush, enablePush, pushState, testPush, type PushState } from '../../lib/push'
import { db } from '../turni/data'

type Prefs = { morning: boolean; evening: boolean; assigned: boolean; swaps: boolean; morning_at: string; evening_at: string }
const DEFAULTS: Prefs = { morning: true, evening: true, assigned: true, swaps: true, morning_at: '08:00', evening_at: '20:00' }

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={cn('relative h-8 w-14 shrink-0 cursor-pointer rounded-full transition-colors', on ? 'bg-pri' : 'bg-line')}>
      <span className={cn('absolute top-1 size-6 rounded-full bg-ink transition-all', on ? 'left-7' : 'left-1')} />
    </button>
  )
}

export default function Notifiche() {
  const { userId } = useHousehold()
  const qc = useQueryClient()
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => { pushState().then(setState).catch(() => setState('unsupported')) }, [])

  const prefsQ = useQuery({
    queryKey: ['push_prefs', userId],
    queryFn: async (): Promise<Prefs> => {
      const { data, error } = await db.from('push_prefs').select('morning, evening, assigned, swaps, morning_at, evening_at').eq('user_id', userId).maybeSingle()
      if (error) throw error
      if (!data) return DEFAULTS
      return { ...data, morning_at: String(data.morning_at).slice(0, 5), evening_at: String(data.evening_at).slice(0, 5) } as Prefs
    },
  })
  const p = prefsQ.data ?? DEFAULTS
  const save = async (patch: Partial<Prefs>) => {
    setErr('')
    const next = { ...p, ...patch }
    qc.setQueryData(['push_prefs', userId], next)
    const { error } = await db.from('push_prefs').upsert({ user_id: userId, ...next, updated_at: new Date().toISOString() })
    if (error) { setErr(errorText(error)); await qc.invalidateQueries({ queryKey: ['push_prefs', userId] }) }
  }

  const toggleDevice = async () => {
    setErr(''); setNote(''); setBusy(true)
    try { setState(state === 'on' ? await disablePush() : await enablePush()) } catch (e) { setErr(errorText(e)) }
    setBusy(false)
  }
  const test = async () => {
    setNote(''); setErr('')
    const ok = await testPush()
    if (ok) setNote('Inviata: deve arrivare tra pochi secondi.'); else setErr('Non sono riuscito a mandare la prova.')
  }

  const row = 'flex min-h-14 items-center gap-3 px-4 py-2.5'
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h2 className="hidden text-[26px] font-bold md:block">Notifiche</h2>

      <section className="flex flex-col gap-3 rounded-[18px] border border-line bg-card p-4">
        <span className="text-[15px] font-semibold">Su questo telefono</span>
        {state === null ? null
          : state === 'install-first' ? (
            <p className="text-[14px] text-soft">Su iPhone le notifiche arrivano solo con Convivo sulla schermata Home. <Link to="/impostazioni/installa" className="font-semibold text-tintink">Come installarlo</Link></p>
          ) : state === 'unsupported' ? (
            <p className="text-[14px] text-soft">Questo browser non riceve notifiche.</p>
          ) : state === 'denied' ? (
            <p className="text-[14px] text-soft">Le notifiche sono bloccate. Riattivale nelle impostazioni del telefono per Convivo, poi torna qui.</p>
          ) : (
            <div className="flex flex-col gap-2">
              <span className="text-[14px] text-soft">{state === 'on' ? 'Attive.' : 'Spente.'}</span>
              <div className="flex flex-wrap gap-2">
                <Button onClick={toggleDevice} loading={busy} variant={state === 'on' ? 'secondary' : 'primary'}>
                  {state === 'on' ? 'Spegni su questo telefono' : 'Attiva le notifiche'}
                </Button>
                {state === 'on' && <Button variant="ghost" onClick={test}>Manda una prova</Button>}
              </div>
            </div>
          )}
        {note && <p className="text-[13.5px] text-amberink">{note}</p>}
      </section>

      <section className="flex flex-col gap-1.5">
        <h3 className="pl-1 text-[13px] font-bold text-mute">Turni</h3>
        <div className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-card">
          <div className={row}>
            <span className="flex grow flex-col"><span className="text-[15px] font-medium">Mattina</span><span className="text-[13px] text-mute">I tuoi turni del giorno</span></span>
            <input type="time" value={p.morning_at} disabled={!p.morning} onChange={(e) => e.target.value && save({ morning_at: e.target.value })}
              aria-label="Ora del promemoria di mattina" className="h-11 rounded-xl border border-line bg-field px-2 text-[16px] text-ink disabled:opacity-40" />
            <Switch on={p.morning} onChange={(v) => save({ morning: v })} label="Promemoria di mattina" />
          </div>
          <div className={row}>
            <span className="flex grow flex-col"><span className="text-[15px] font-medium">Sera</span><span className="text-[13px] text-mute">Se ne hai ancora da segnare</span></span>
            <input type="time" value={p.evening_at} disabled={!p.evening} onChange={(e) => e.target.value && save({ evening_at: e.target.value })}
              aria-label="Ora del promemoria di sera" className="h-11 rounded-xl border border-line bg-field px-2 text-[16px] text-ink disabled:opacity-40" />
            <Switch on={p.evening} onChange={(v) => save({ evening: v })} label="Promemoria di sera" />
          </div>
          <div className={row}>
            <span className="flex grow flex-col"><span className="text-[15px] font-medium">Turno ricevuto</span><span className="text-[13px] text-mute">Quando qualcuno ti assegna o ti estrae</span></span>
            <Switch on={p.assigned} onChange={(v) => save({ assigned: v })} label="Turno ricevuto" />
          </div>
          <div className={row}>
            <span className="flex grow flex-col"><span className="text-[15px] font-medium">Scambi</span><span className="text-[13px] text-mute">Richieste e risposte</span></span>
            <Switch on={p.swaps} onChange={(v) => save({ swaps: v })} label="Scambi" />
          </div>
        </div>
      </section>
      <ErrorNote>{err}</ErrorNote>
    </div>
  )
}
