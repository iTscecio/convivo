import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Logo } from '../components/Logo'
import { ColorPicker } from '../components/ColorPicker'
import { Button, ErrorNote, Field } from '../components/ui'
import { useAuth } from '../lib/auth'
import { setMyColor, useMemberships, useProfile } from '../lib/household'
import { errorText, supabase } from '../lib/supabase'
import { deviceTimezone, MEMBER_COLORS } from '../lib/utils'

export default function CreateHousehold() {
  const { session } = useAuth()
  const profile = useProfile()
  const memberships = useMemberships()
  const qc = useQueryClient()
  const nav = useNavigate()
  const [name, setName] = useState('')
  const [color, setColor] = useState<string>(MEMBER_COLORS[0].hex)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const first = profile.data?.first_name
  const hasHouses = (memberships.data?.length ?? 0) > 0

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setErr('Scrivi un nome per la casa.')
    setBusy(true)
    setErr('')
    try {
      let { data: hid, error } = await supabase.rpc('create_household', { p_name: name.trim(), p_timezone: deviceTimezone() })
      if (error?.code === '22023') ({ data: hid, error } = await supabase.rpc('create_household', { p_name: name.trim(), p_timezone: 'Europe/Rome' }))
      if (error) throw error
      await setMyColor(hid!, session!.user.id, color)
      await qc.invalidateQueries()
      nav('/', { replace: true })
    } catch (e) {
      setErr(errorText(e))
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-6 pt-8">
      <form onSubmit={submit} className="flex flex-1 flex-col justify-between gap-8">
        <div className="flex flex-col gap-6">
          <Logo size={48} />
          <div className="flex flex-col gap-2">
            <h1 className="text-[26px] font-bold leading-tight">{hasHouses ? 'Crea un’altra casa' : 'Crea la tua casa'}</h1>
            <p className="text-[15px] leading-relaxed text-soft">
              {first ? `Ciao ${first}. ` : ''}Dai un nome alla casa: potrai cambiarlo quando vuoi.
            </p>
          </div>
          <Field id="nome" label="Nome della casa" placeholder="Es. Casa Rossi" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <ColorPicker value={color} onChange={setColor} />
          <p className="text-[13px] leading-relaxed text-mute">Ti hanno invitato? Apri il link che hai ricevuto, senza creare una casa nuova.</p>
        </div>
        <div className="flex flex-col gap-2">
          <ErrorNote>{err}</ErrorNote>
          <Button type="submit" loading={busy} className="w-full">Crea casa</Button>
          {hasHouses && <Link to="/" className="py-3 text-center text-[15px] font-semibold text-mute">Annulla</Link>}
        </div>
      </form>
    </main>
  )
}
