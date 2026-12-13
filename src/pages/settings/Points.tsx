import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ErrorNote } from '../../components/ui'
import { useHousehold } from '../../lib/household'
import { errorText, supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'

export default function Points() {
  const { current, isAdmin } = useHousehold()
  const h = current.household
  const settings = (h.settings ?? {}) as Record<string, unknown>
  const on = settings.gamification_enabled === true
  const qc = useQueryClient()
  const [err, setErr] = useState('')

  const toggle = async () => {
    setErr('')
    const { error } = await supabase.from('households').update({ settings: { ...settings, gamification_enabled: !on } }).eq('id', h.id)
    if (error) setErr(errorText(error)); else await qc.invalidateQueries({ queryKey: ['memberships'] })
  }

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h2 className="hidden text-[26px] font-bold md:block">Punti nei turni</h2>
      <div className="flex items-center gap-4 rounded-[18px] border border-line bg-card p-4">
        <div className="flex grow flex-col gap-1">
          <span id="pts" className="text-[15px] font-semibold">Assegna punti a chi completa un turno</span>
          <span className="text-[13px] leading-relaxed text-mute">Ogni turno vale dei punti; nella Dashboard si vede chi ha contribuito di più. Si può spegnere in ogni momento.</span>
        </div>
        <button type="button" role="switch" aria-checked={on} aria-labelledby="pts" disabled={!isAdmin} onClick={toggle}
          className={cn('relative h-8 w-14 shrink-0 cursor-pointer rounded-full transition-colors disabled:cursor-default disabled:opacity-60', on ? 'bg-pri' : 'bg-line')}>
          <span className={cn('absolute top-1 size-6 rounded-full bg-ink transition-all', on ? 'left-7' : 'left-1')} />
        </button>
      </div>
      {!isAdmin && <p className="text-[13px] text-mute">Solo un amministratore può cambiarlo.</p>}
      <ErrorNote>{err}</ErrorNote>
    </div>
  )
}
