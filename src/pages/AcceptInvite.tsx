import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Logo } from '../components/Logo'
import { ColorPicker } from '../components/ColorPicker'
import { Avatar, Button, Card, ErrorNote, Spinner } from '../components/ui'
import { useAuth } from '../lib/auth'
import { setMyColor, useProfile } from '../lib/household'
import { errorText, supabase } from '../lib/supabase'
import { fullName, initials, MEMBER_COLORS } from '../lib/utils'

export default function AcceptInvite() {
  const { token = '' } = useParams()
  const { session } = useAuth()
  const profile = useProfile()
  const qc = useQueryClient()
  const nav = useNavigate()
  const [color, setColor] = useState<string>(MEMBER_COLORS[1].hex)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const preview = useQuery({
    queryKey: ['invite', token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_invite_preview', { p_token: token })
      if (error) throw error
      return data?.[0] ?? null
    },
  })

  const accept = async () => {
    setBusy(true)
    setErr('')
    try {
      const { data: hid, error } = await supabase.rpc('accept_invite', { p_token: token })
      if (error) throw error
      await setMyColor(hid!, session!.user.id, color)
      await qc.invalidateQueries()
      nav('/', { replace: true })
    } catch (e) {
      setErr(errorText(e))
      setBusy(false)
    }
  }

  const otherAccount = async () => {
    await supabase.auth.signOut()
    nav(`/accesso?dopo=${encodeURIComponent(`/invito/${token}`)}`, { replace: true })
  }

  if (preview.isLoading) return <Spinner />
  const inv = preview.data
  const p = profile.data
  const valid = inv?.is_valid
  const until = inv ? new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long' }).format(new Date(inv.expires_at)) : ''

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-between gap-8 px-5 pb-6 pt-8">
      <div className="flex flex-col gap-6">
        <Logo size={48} />
        {!valid ? (
          <div className="flex flex-col gap-2">
            <h1 className="text-[26px] font-bold leading-tight">Invito non valido</h1>
            <p className="text-[15px] leading-relaxed text-soft">
              Il link è scaduto, è già stato usato o è stato annullato. Chiedi a chi ti ha invitato di mandarne uno nuovo.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="text-[26px] font-bold leading-tight">Entra in {inv.household_name}</h1>
              <p className="text-[15px] leading-relaxed text-soft">
                Sei stato invitato come {inv.role === 'admin' ? 'amministratore' : 'membro'}. L’invito scade il {until}.
              </p>
            </div>
            <Card className="flex items-center gap-3">
              <Avatar text={initials(p?.first_name, p?.last_name, session?.user.email)} color={color} />
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-[14px] font-semibold">{fullName(p?.first_name, p?.last_name, session?.user.email)}</span>
                <span className="truncate text-[13px] text-mute">{session?.user.email}</span>
              </div>
            </Card>
            <ColorPicker value={color} onChange={setColor} />
          </>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <ErrorNote>{err}</ErrorNote>
        {valid ? <Button onClick={accept} loading={busy} className="w-full">Entra in casa</Button> : <Button onClick={() => nav('/')} className="w-full">Vai a Convivo</Button>}
        <Button variant="ghost" onClick={otherAccount} className="w-full">Usa un altro account</Button>
      </div>
    </main>
  )
}
