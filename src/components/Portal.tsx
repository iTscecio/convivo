// Apre i pannelli direttamente sopra tutta l'app (fuori dalle pagine animate).
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'

export function Portal({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return <>{children}</>
  return createPortal(children, document.body)
}
