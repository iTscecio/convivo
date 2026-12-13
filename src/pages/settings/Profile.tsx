import { useEffect, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Avatar, Button, Card, ErrorNote, Field } from '../../components/ui'
import { ColorPicker } from '../../components/ColorPicker'
import { setMyColor, useHousehold, useProfile } from '../../lib/household'
import { errorText, supabase } from '../../lib/supabase'
import { initials } from '../../lib/utils'

export default function Profile() {
  const { current, userId } = useHousehold()
  const profile = useProfile().data
  const qc = useQueryClient()
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [color, setColor] = useState(current.color)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => {
    if (profile) { setFirst(profile.first_name); setLast(profile.last_name) }
  }, [profile])

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr(''); setMsg('')
    try {
      const { error } = await supabase.from('profiles').update({ first_name: first.trim(), last_name: last.trim() }).eq('id', userId)
      if (error) throw error
      if (color !== current.color) await setMyColor(current.household.id, userId, color)
      await qc.invalidateQueries()
      setMsg('Salvato.')
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }

  return (
    <form onSubmit={save} className="flex max-w-xl flex-col gap-5">
      <h2 className="hidden text-[26px] font-bold md:block">Profilo</h2>
      <Card className="flex items-center gap-3">
        <Avatar text={initials(first, last, profile?.email)} color={color} size={48} />
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-[16px] font-bold">{`${first} ${last}`.trim() || 'Senza nome'}</span>
          <span className="truncate text-[13px] text-mute">{profile?.email}</span>
        </div>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="first" label="Nome" value={first} maxLength={80} onChange={(e) => setFirst(e.target.value)} autoComplete="given-name" />
        <Field id="last" label="Cognome" value={last} maxLength={80} onChange={(e) => setLast(e.target.value)} autoComplete="family-name" />
      </div>
      <ColorPicker value={color} onChange={setColor} />
      <p className="text-[13px] text-mute">Il colore vale per «{current.household.name}»: ti riconoscono così nei turni e nel calendario.</p>
      <ErrorNote>{err}</ErrorNote>
      {msg && <p role="status" className="text-[14px] text-tintink">{msg}</p>}
      <Button type="submit" loading={busy} className="sm:self-start">Salva</Button>
    </form>
  )
}
