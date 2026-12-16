// Animazione d'ingresso (Battito): l'icona batte con un'onda ambra, poi il benvenuto e si entra nell'icona.
// Parte a ogni avvio dell'app (non quando si cambia pagina).
import { useEffect } from 'react'
import { reducedMotion } from '../lib/motion'

let shown = false
/** Vera solo la prima volta dopo l'apertura dell'app. */
export function splashOnce(): boolean {
  if (shown) return false
  shown = true
  return true
}

const ICON = `${import.meta.env.BASE_URL}icons/icon-512.png?v=4`

export function Splash({ houseName, onDone }: { houseName: string; onDone: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDone, reducedMotion() ? 1400 : 3100)
    return () => window.clearTimeout(t)
  }, [onDone])
  return (
    <div role="status" aria-label={`Benvenuto in casa ${houseName}`} onClick={onDone}
      className="splash splash-battito fixed inset-0 z-[70] flex items-center justify-center bg-bg">
      <span aria-hidden className="s-ring absolute size-[116px] rounded-[26%] border-[3px] border-amberink" />
      <img src={ICON} alt="" width={116} height={116} draggable={false} className="s-icon absolute rounded-[22%]" />
      <div className="s-text absolute flex flex-col items-center gap-0.5 px-8 text-center">
        <span className="text-[16px] font-semibold text-soft">Benvenuto in casa</span>
        <span className="text-[30px] font-bold leading-tight text-ink">{houseName}</span>
      </div>
    </div>
  )
}
