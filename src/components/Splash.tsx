// Animazione d'ingresso (Battito): l'icona batte con un'onda ambra, poi il benvenuto e si entra nell'icona.
// Parte a ogni avvio dell'app (non quando si cambia pagina), subito, mentre i dati si caricano sotto.
import { useEffect } from 'react'
import { reducedMotion } from '../lib/motion'
import { useScrollLock } from '../lib/scrollLock'

const HOUSE_KEY = 'convivo.casa'

/** Ricorda il nome della casa sul telefono, per l'ingresso della prossima apertura. */
export function rememberHouse(name: string) {
  try { if (localStorage.getItem(HOUSE_KEY) !== name) localStorage.setItem(HOUSE_KEY, name) } catch { /* niente */ }
}

function hasSession(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? ''
      if (k.startsWith('sb-') && k.endsWith('-auth-token')) return true
    }
  } catch { /* niente */ }
  return false
}

/**
 * Decide all'apertura dell'app, prima di caricare qualsiasi dato: parte solo se
 * c'è una sessione salvata e conosciamo già il nome della casa.
 */
export function splashAtStart(): string | null {
  if (typeof window === 'undefined' || location.pathname.startsWith('/accesso') || location.pathname.startsWith('/invito')) return null
  try {
    const name = localStorage.getItem(HOUSE_KEY)
    return name && hasSession() ? name : null
  } catch {
    return null
  }
}

const ICON = `${import.meta.env.BASE_URL}icons/icon-512.png?v=4`

export function Splash({ houseName, onDone }: { houseName: string; onDone: () => void }) {
  useScrollLock()
  useEffect(() => {
    const t = window.setTimeout(onDone, reducedMotion() ? 1400 : 3100)
    return () => window.clearTimeout(t)
  }, [onDone])
  return (
    <div role="status" aria-label={`Benvenuto in casa ${houseName}`} onClick={onDone}
      className="splash splash-battito fixed inset-0 touch-none z-[70] flex items-center justify-center bg-bg">
      <span aria-hidden className="s-ring absolute size-[116px] rounded-[26%] border-[3px] border-amberink" />
      <img src={ICON} alt="" width={116} height={116} draggable={false} className="s-icon absolute rounded-[22%]" />
      <div className="s-text absolute flex flex-col items-center gap-0.5 px-8 text-center">
        <span className="text-[16px] font-semibold text-soft">Benvenuto in casa</span>
        <span className="text-[30px] font-bold leading-tight text-ink">{houseName}</span>
      </div>
    </div>
  )
}
