import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, LoaderCircle } from 'lucide-react'
import { cn } from '../../lib/utils'

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  loading?: boolean
}
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = 'primary', loading, className, children, disabled, ...rest }, ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex h-12 items-center justify-center gap-2 rounded-xl px-5 text-[15px] font-semibold transition-colors disabled:opacity-60 cursor-pointer disabled:cursor-default',
        variant === 'primary' && 'bg-pri text-onpri hover:bg-[#6FBDD4]',
        variant === 'secondary' && 'border border-edge bg-card text-ink hover:bg-[#222C30]',
        variant === 'ghost' && 'bg-transparent text-mute hover:text-ink',
        variant === 'danger' && 'border border-[#6B3A33] bg-dangerbg text-danger hover:bg-[#5A2D28]',
        className,
      )}
      {...rest}
    >
      {loading && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
})

export function Field({ label, id, hint, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; id: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold text-soft">{label}</label>
      <input
        id={id}
        className="h-12 rounded-xl border border-edge bg-field px-3.5 text-[16px] text-ink placeholder:text-mute disabled:opacity-70"
        {...rest}
      />
      {hint && <p className="text-[13px] text-mute">{hint}</p>}
    </div>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('rounded-[18px] border border-line bg-card p-4', className)}>{children}</div>
}

/** Testo scuro sui colori chiari, chiaro su quelli scuri (contrasto leggibile). */
export function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  const L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
  return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? '#12181A' : '#FFFFFF'
}

export function Avatar({ text, color, size = 40, label }: { text: string; color?: string; size?: number; label?: string }) {
  return (
    <span
      role="img"
      aria-label={label ?? text}
      className="flex shrink-0 items-center justify-center rounded-full font-bold"
      style={{ width: size, height: size, fontSize: Math.round(size / 3), background: color ?? '#46281D', color: textOn(color ?? '#46281D') }}
    >
      {text}
    </span>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null
  return <p role="alert" className="rounded-xl bg-dangerbg px-3.5 py-2.5 text-[14px] text-danger">{children}</p>
}

export function PageHeader({ title, back = '/' }: { title: string; back?: string }) {
  return (
    <header className="sticky top-0 z-10 flex h-[60px] items-center gap-1 border-b border-line bg-bg/95 px-2 backdrop-blur">
      <Link to={back} aria-label="Indietro" className="flex size-11 items-center justify-center rounded-xl text-ink hover:bg-card">
        <ChevronLeft className="size-5" aria-hidden />
      </Link>
      <h1 className="text-[17px] font-bold">{title}</h1>
    </header>
  )
}

export function Spinner({ label = 'Caricamento…' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center text-mute" role="status">
      <LoaderCircle className="size-6 animate-spin" aria-hidden />
      <span className="sr-only">{label}</span>
    </div>
  )
}
