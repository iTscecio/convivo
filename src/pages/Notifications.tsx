import { Link } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, PageHeader, Spinner } from '../components/ui'
import { useHousehold } from '../lib/household'
import { supabase } from '../lib/supabase'

export default function Notifications() {
  const { current, userId } = useHousehold()
  const qc = useQueryClient()
  const hid = current.household.id
  const list = useQuery({
    queryKey: ['notifications', hid, userId],
    queryFn: async () => {
      const { data, error } = await supabase.from('notifications').select('*').eq('household_id', hid).eq('user_id', userId)
        .order('created_at', { ascending: false }).limit(50)
      if (error) throw error
      return data
    },
  })
  const unread = list.data?.filter((n) => !n.read_at).map((n) => n.id) ?? []
  const markAll = async () => {
    await supabase.rpc('mark_notifications_read', { p_ids: unread })
    await qc.invalidateQueries({ queryKey: ['notifications'] })
    await qc.invalidateQueries({ queryKey: ['unread'] })
  }
  const when = (iso: string) => new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

  return (
    <div className="min-h-dvh">
      <PageHeader title="Notifiche" />
      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-5">
        {list.isLoading ? <Spinner /> : !list.data?.length ? (
          <p className="pt-16 text-center text-[15px] text-soft">Nessuna notifica per ora.</p>
        ) : (
          <>
            {unread.length > 0 && <Button variant="secondary" onClick={markAll} className="self-end">Segna tutte come lette</Button>}
            <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
              {list.data.map((n) => (
                <li key={n.id} className="flex gap-3 px-4 py-3">
                  <span className={`mt-2 size-2 shrink-0 rounded-full ${n.read_at ? 'bg-transparent' : 'bg-pri'}`} aria-label={n.read_at ? undefined : 'Non letta'} />
                  <div className="flex flex-col">
                    {n.type.startsWith('chore') ? <Link to="/turni" className="text-[15px] font-medium text-ink no-underline">{n.title}</Link>
                      : <span className="text-[15px] font-medium">{n.title}</span>}
                    {n.body && <span className="text-[13px] text-soft">{n.body}</span>}
                    <span className="text-[12px] text-mute">{when(n.created_at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  )
}
