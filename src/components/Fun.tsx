// Tocchi simpatici: il nome della casa dice una frase, l'icona vibra.
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { House } from 'lucide-react'
import { Logo } from './Logo'
import { buzz, pickLine, replay } from '../lib/motion'

export function HouseChip({ name }: { name: string }) {
  const [line, setLine] = useState<{ text: string; n: number } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const say = () => {
    buzz(8)
    setLine((l) => ({ text: pickLine(l?.text), n: (l?.n ?? 0) + 1 }))
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setLine(null), 2600)
  }
  return (
    <span className="mt-1.5 flex max-w-full items-center gap-2 self-start">
      <button type="button" onClick={say}
        className="inline-flex max-w-[60%] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-card px-2.5 py-1 text-[13px] font-semibold text-soft hover:border-edge">
        <House className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{name}</span>
      </button>
      {line && (
        <span key={line.n} role="status"
          className="anim-bubble relative min-w-0 truncate rounded-2xl rounded-bl-md border border-edge bg-cardhover px-3 py-1 text-[13.5px] font-semibold text-ink">
          {line.text}
        </span>
      )}
    </span>
  )
}

export function LogoButton({ size = 38 }: { size?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  return (
    <Link to="/" aria-label="Convivo, home" className="mr-2 flex items-center"
      onClick={() => { replay(ref.current, 'anim-wiggle'); buzz(25) }}>
      <span ref={ref} className="inline-flex"><Logo size={size} /></span>
    </Link>
  )
}
