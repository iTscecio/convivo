import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Share2 } from 'lucide-react'
import { Avatar, Button, Card, ErrorNote } from '../../components/ui'
import { useHousehold } from '../../lib/household'
import { errorText, supabase, type Role } from '../../lib/supabase'
import { cn, daysLeft, fullName, initials, inviteLink } from '../../lib/utils'

function useMembers(hid: string) {
  return useQuery({
    queryKey: ['members', hid],
    queryFn: async () => {
      const { data: m, error } = await supabase.from('household_members').select('user_id, role, color, is_minor, joined_at').eq('household_id', hid).order('joined_at')
      if (error) throw error
      const ids = m.map((x) => x.user_id)
      const { data: p, error: e2 } = await supabase.from('profiles').select('id, first_name, last_name, email').in('id', ids)
      if (e2) throw e2
      return m.map((x) => ({ ...x, profile: p.find((y) => y.id === x.user_id) }))
    },
  })
}

function useInvites(hid: string, enabled: boolean) {
  return useQuery({
    queryKey: ['invites', hid],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('household_invites')
        .select('id, role, email, expires_at, accepted_at, revoked_at, created_at, uses')
        .eq('household_id', hid).is('revoked_at', null)
        .gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false })
      if (error) throw error
      // i link senza email restano attivi anche dopo che qualcuno è entrato
      return data.filter((i) => !i.email || !i.accepted_at)
    },
  })
}

const roleLabel = (r: Role) => (r === 'admin' ? 'Amministratore' : 'Membro')

export default function Members() {
  const { current, isAdmin, userId } = useHousehold()
  const hid = current.household.id
  const qc = useQueryClient()
  const members = useMembers(hid)
  const invites = useInvites(hid, isAdmin)
  const [role, setRole] = useState<Role>('member')
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [err, setErr] = useState('')

  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['members', hid] }), qc.invalidateQueries({ queryKey: ['invites', hid] })])

  const create = async () => {
    setBusy(true); setErr(''); setCopied(false)
    const { data, error } = await supabase.rpc('create_invite', { p_household_id: hid, p_role: role, p_valid_days: 7 })
    setBusy(false)
    if (error || !data?.[0]) return setErr(errorText(error))
    setLink(inviteLink(window.location.origin, data[0].token))
    await refresh()
  }
  const share = async () => {
    const text = `Entra in ${current.household.name} su Convivo`
    if (navigator.share) { try { await navigator.share({ title: 'Convivo', text, url: link }); return } catch { /* annullato */ } }
    await copy()
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true) } catch { setErr('Non riesco a copiare: seleziona il link e copialo a mano.') }
  }
  const revoke = async (id: string) => {
    const { error } = await supabase.from('household_invites').update({ revoked_at: new Date().toISOString() }).eq('id', id)
    if (error) setErr(errorText(error)); else await refresh()
  }
  const setMemberRole = async (uid: string, r: Role) => {
    setErr('')
    const { error } = await supabase.from('household_members').update({ role: r }).eq('household_id', hid).eq('user_id', uid)
    if (error) setErr(error.message.includes('almeno un amministratore') ? 'Serve almeno un amministratore in casa.' : errorText(error))
    await refresh(); await qc.invalidateQueries({ queryKey: ['memberships'] })
  }
  const setMinor = async (uid: string, v: boolean) => {
    setErr('')
    const { error } = await supabase.from('household_members').update({ is_minor: v }).eq('household_id', hid).eq('user_id', uid)
    if (error) setErr(errorText(error))
    await refresh()
  }
  const remove = async (uid: string, name: string) => {
    if (!window.confirm(`Vuoi togliere ${name} dalla casa?`)) return
    const { error } = await supabase.from('household_members').delete().eq('household_id', hid).eq('user_id', uid)
    if (error) setErr(errorText(error)); else await refresh()
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h2 className="hidden text-[26px] font-bold md:block">Membri e inviti</h2>
      <ErrorNote>{err}</ErrorNote>

      <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-card">
        {members.data?.map((m) => {
          const name = fullName(m.profile?.first_name, m.profile?.last_name, m.profile?.email)
          const me = m.user_id === userId
          return (
            <li key={m.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
              <Avatar text={initials(m.profile?.first_name, m.profile?.last_name, m.profile?.email)} color={m.color} label={name} />
              <div className="flex min-w-0 grow basis-40 flex-col">
                <span className="truncate text-[15px] font-semibold">{name}{me ? ' (tu)' : ''}</span>
                <span className="truncate text-[13px] text-mute">{m.profile?.email}</span>
                {m.is_minor && <span className="mt-1 self-start rounded-full bg-amberbg px-2 py-0.5 text-[12px] font-bold text-amberink">Minorenne</span>}
              </div>
              {isAdmin && !me ? (
                <div className="flex items-center gap-1">
                  <label className="sr-only" htmlFor={`r-${m.user_id}`}>Ruolo di {name}</label>
                  <select id={`r-${m.user_id}`} value={m.role} onChange={(e) => setMemberRole(m.user_id, e.target.value as Role)}
                    className="h-11 rounded-[10px] border border-line bg-field px-2 text-[16px] text-ink">
                    <option value="member">Membro</option>
                    <option value="admin" disabled={m.is_minor}>Amministratore</option>
                  </select>
                  <Button variant="ghost" className="h-11 px-3 text-danger" onClick={() => remove(m.user_id, name)}>Togli</Button>
                </div>
              ) : null}
              {isAdmin && !me && m.role !== 'admin' ? (
                <label className="flex w-full cursor-pointer items-center gap-3 pl-[52px]">
                  <span className="grow text-[14px] text-soft">Minorenne<span className="block text-[12.5px] text-mute">Non vede bollette, spese e documenti</span></span>
                  <button type="button" role="switch" aria-checked={m.is_minor} aria-label={`${name} minorenne`}
                    onClick={() => setMinor(m.user_id, !m.is_minor)}
                    className={cn('relative h-8 w-14 shrink-0 cursor-pointer rounded-full transition-colors', m.is_minor ? 'bg-pri' : 'bg-line')}>
                    <span className={cn('absolute top-1 size-6 rounded-full bg-ink transition-all', m.is_minor ? 'left-7' : 'left-1')} />
                  </button>
                </label>
              ) : (
                <span className="rounded-full bg-accentbg px-2.5 py-1 text-[13px] font-semibold text-accentink">{roleLabel(m.role)}</span>
              )}
            </li>
          )
        })}
      </ul>

      {isAdmin ? (
        <>
          <section className="flex flex-col gap-3">
            <div>
              <h3 className="text-[17px] font-bold">Invita qualcuno</h3>
              <p className="text-[14px] text-soft">Un link per tutte le persone che vuoi: vale 7 giorni.</p>
            </div>
            <Card className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <span id="role-l" className="text-[13px] font-semibold text-soft">Entra come</span>
                <div role="group" aria-labelledby="role-l" className="flex gap-1 rounded-xl border border-line p-[3px]">
                  {(['member', 'admin'] as Role[]).map((r) => (
                    <button key={r} type="button" aria-pressed={role === r} onClick={() => { setRole(r); setLink('') }}
                      className={cn('h-11 flex-1 cursor-pointer rounded-[10px] border text-[14px] font-semibold',
                        role === r ? 'border-pri bg-tint text-tintink' : 'border-transparent bg-transparent text-mute')}>
                      {roleLabel(r)}
                    </button>
                  ))}
                </div>
              </div>
              {link ? (
                <>
                  <input readOnly value={link} aria-label="Link di invito" onFocus={(e) => e.currentTarget.select()}
                    className="h-12 rounded-xl border border-dashed border-edge bg-transparent px-3.5 text-[16px] text-soft" />
                  <Button onClick={share}><Share2 className="size-4" aria-hidden />Condividi link</Button>
                  <Button variant="secondary" onClick={copy}><Copy className="size-4" aria-hidden />{copied ? 'Copiato' : 'Copia'}</Button>
                  <p className="text-[13px] text-mute">Vale per tutte le persone a cui lo mandi. Si vede solo adesso: se lo perdi, creane uno nuovo.</p>
                </>
              ) : (
                <Button onClick={create} loading={busy}>Crea link di invito</Button>
              )}
            </Card>
          </section>
          {!!invites.data?.length && (
            <section className="flex flex-col gap-2">
              <h3 className="text-[15px] font-bold">Link attivi</h3>
              <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-card">
                {invites.data.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-2">
                    <div className="flex flex-col">
                      <span className="text-[14px] font-semibold">Invito come {roleLabel(i.role).toLowerCase()}</span>
                      <span className="text-[13px] text-mute">
                        {i.uses ? `${i.uses} ${i.uses === 1 ? 'persona entrata' : 'persone entrate'}` : 'Nessuno è ancora entrato'} · scade tra {daysLeft(i.expires_at)} giorni
                      </span>
                    </div>
                    <Button variant="ghost" className="h-11 px-3 text-danger" onClick={() => revoke(i.id)}>Annulla link</Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <p className="text-[14px] text-mute">Per invitare qualcuno chiedi a un amministratore della casa.</p>
      )}
    </div>
  )
}
