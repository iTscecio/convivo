import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search as SearchIcon } from 'lucide-react'
import { PageHeader } from '../components/ui'
import { useHousehold } from '../lib/household'
import { supabase } from '../lib/supabase'

const KIND: Record<string, string> = {
  task: 'Attività', chore: 'Turno', bill: 'Bolletta', document: 'Documento',
  appointment: 'Appuntamento', product: 'Spesa', waste: 'Raccolta',
}

export default function Search() {
  const { current } = useHousehold()
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250)
    return () => clearTimeout(t)
  }, [q])

  const res = useQuery({
    queryKey: ['search', current.household.id, term],
    enabled: term.length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('global_search', { p_household_id: current.household.id, p_query: term, p_limit: 8 })
      if (error) throw error
      return data ?? []
    },
  })

  return (
    <div className="min-h-dvh">
      <PageHeader title="Cerca" />
      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-5">
        <label className="flex h-12 items-center gap-2.5 rounded-xl border border-edge bg-field px-3.5">
          <SearchIcon className="size-4 text-mute" aria-hidden />
          <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca in tutta la casa…" aria-label="Cerca in tutta la casa"
            className="min-w-0 grow bg-transparent text-[15px] text-ink outline-none placeholder:text-mute" />
        </label>
        {term.length < 2 ? (
          <p className="text-[14px] text-mute">Scrivi almeno due lettere: cerco tra turni, bollette, documenti, appuntamenti, attività e spesa.</p>
        ) : res.data && res.data.length === 0 ? (
          <p className="text-[14px] text-mute">Nessun risultato per «{term}».</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
            {res.data?.map((r) => (
              <li key={`${r.kind}-${r.item_id}`} className="flex flex-col px-4 py-3">
                <span className="text-[12px] font-semibold text-tintink">{KIND[r.kind] ?? r.kind}</span>
                <span className="text-[15px] font-medium">{r.title}</span>
                {r.subtitle && <span className="text-[13px] text-mute">{r.subtitle}</span>}
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}
