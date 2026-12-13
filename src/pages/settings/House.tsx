import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Check, Plus } from 'lucide-react'
import { Button, Card, ErrorNote, Field } from '../../components/ui'
import { useHousehold, useSwitchHousehold } from '../../lib/household'
import { errorText, supabase } from '../../lib/supabase'

export default function House() {
  const { current, all, isAdmin, userId } = useHousehold()
  const h = current.household
  const qc = useQueryClient()
  const nav = useNavigate()
  const switcher = useSwitchHousehold()
  const [name, setName] = useState(h.name)
  const [tz, setTz] = useState(h.timezone)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => { setName(h.name); setTz(h.timezone) }, [h.id, h.name, h.timezone])
  const zones = useMemo(() => {
    try { return Intl.supportedValuesOf('timeZone') } catch { return ['Europe/Rome'] }
  }, [])

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setErr('Il nome non può essere vuoto.')
    setBusy(true); setErr(''); setMsg('')
    const { error } = await supabase.from('households').update({ name: name.trim(), timezone: tz }).eq('id', h.id)
    if (error) setErr(errorText(error))
    else { await qc.invalidateQueries({ queryKey: ['memberships'] }); setMsg('Salvato.') }
    setBusy(false)
  }

  const leave = async () => {
    if (!window.confirm(`Vuoi uscire da «${h.name}»? Per rientrare servirà un nuovo invito.`)) return
    setErr('')
    const { error } = await supabase.from('household_members').delete().eq('household_id', h.id).eq('user_id', userId)
    if (error) return setErr(error.message.includes('almeno un amministratore')
      ? 'Sei l’unico amministratore: prima nomina amministratore un altro membro.' : errorText(error))
    const other = all.find((m) => m.household.id !== h.id)
    if (other) await switcher.mutateAsync(other.household.id)
    await qc.invalidateQueries()
    nav('/', { replace: true })
  }

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h2 className="hidden text-[26px] font-bold md:block">Casa</h2>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field id="hname" label="Nome della casa" value={name} maxLength={80} disabled={!isAdmin} onChange={(e) => setName(e.target.value)} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="tz" className="text-[13px] font-semibold text-soft">Fuso orario</label>
          <select id="tz" value={tz} disabled={!isAdmin} onChange={(e) => setTz(e.target.value)}
            className="h-12 rounded-xl border border-edge bg-field px-3 text-[15px] text-ink disabled:opacity-70">
            {!zones.includes(tz) && <option value={tz}>{tz}</option>}
            {zones.map((z) => <option key={z} value={z}>{z.replaceAll('_', ' ')}</option>)}
          </select>
        </div>
        {!isAdmin && <p className="text-[13px] text-mute">Solo un amministratore può cambiare questi dati.</p>}
        <ErrorNote>{err}</ErrorNote>
        {msg && <p role="status" className="text-[14px] text-tintink">{msg}</p>}
        {isAdmin && <Button type="submit" loading={busy} className="sm:self-start">Salva</Button>}
      </form>

      <section className="flex flex-col gap-2">
        <h3 className="text-[15px] font-bold">Le tue case</h3>
        <Card className="flex flex-col divide-y divide-line p-0">
          {all.map((m) => (
            <button key={m.household.id} type="button" onClick={() => switcher.mutate(m.household.id)}
              className="flex min-h-12 cursor-pointer items-center gap-3 bg-transparent px-4 text-left text-[15px] text-ink">
              <span className="grow">{m.household.name}</span>
              {m.household.id === h.id && <Check className="size-5 text-tintink" aria-label="Casa attiva" />}
            </button>
          ))}
          <Link to="/nuova-casa" className="flex min-h-12 items-center gap-3 px-4 text-[15px] font-medium text-tintink no-underline">
            <Plus className="size-5" aria-hidden />Crea un’altra casa
          </Link>
        </Card>
      </section>

      <Button variant="danger" onClick={leave} className="sm:self-start">Esci da questa casa</Button>
    </div>
  )
}
