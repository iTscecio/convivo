import { useState } from 'react'
import { Button } from './ui'
import { useScrollLock } from '../lib/scrollLock'
import { markReleasesSeen, releaseDate, unseenReleases } from '../lib/releases'

/** Dopo un aggiornamento mostra da sola le novità non ancora viste. */
export function WhatsNew() {
  const [list] = useState(unseenReleases)
  const [open, setOpen] = useState(list.length > 0)
  useScrollLock(open)
  if (!open) return null
  const close = () => { markReleasesSeen(); setOpen(false) }
  return (
    <div className="fixed inset-0 z-50 flex touch-none items-end justify-center bg-black/60 p-3 md:items-center" role="dialog" aria-modal="true" aria-labelledby="wn-title">
      <div className="flex max-h-[85dvh] w-full max-w-md flex-col gap-4 overflow-y-auto overscroll-contain rounded-[22px] border border-line bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <h2 id="wn-title" className="text-[22px] font-bold">Novità</h2>
        {list.map((r) => (
          <section key={r.version} className="flex flex-col gap-2">
            <h3 className="text-[15px] font-bold">Convivo {r.version} <span className="font-normal text-mute">· {releaseDate(r.date)}</span></h3>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-[15px] text-soft">{r.items.map((i) => <li key={i}>{i}</li>)}</ul>
          </section>
        ))}
        <Button onClick={close}>Ok</Button>
      </div>
    </div>
  )
}
