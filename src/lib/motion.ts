// Piccoli effetti: coriandoli, vibrazione, controllo di «Riduci movimento».

export function reducedMotion(): boolean {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false }
}

/** Vibrazione breve dove il telefono lo permette (Android; iPhone la ignora). */
export function buzz(ms = 12) {
  try { navigator.vibrate?.(ms) } catch { /* niente */ }
}

const COLORS = ['#F07A5E', '#8FB0F5', '#F8D88F', '#B9CDFA', '#F7A48F', '#EEF1F8']

/** Coriandoli che partono dal centro di un elemento. */
export function confetti(from: Element | null, count = 22) {
  if (!from || reducedMotion()) return
  const r = from.getBoundingClientRect()
  const x = r.left + r.width / 2
  const y = r.top + r.height / 2
  for (let i = 0; i < count; i++) {
    const el = document.createElement('span')
    el.className = 'cv-confetti'
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.5
    const d = 50 + Math.random() * 70
    el.style.left = `${x - 4}px`
    el.style.top = `${y - 6}px`
    el.style.background = COLORS[i % COLORS.length]
    el.style.setProperty('--dx', `${Math.cos(a) * d}px`)
    el.style.setProperty('--dy', `${Math.sin(a) * d + 40}px`)
    el.style.setProperty('--rot', `${Math.round(Math.random() * 540 - 270)}deg`)
    if (i % 3 === 0) { el.style.width = '6px'; el.style.height = '6px'; el.style.borderRadius = '50%' }
    document.body.appendChild(el)
    setTimeout(() => el.remove(), 1000)
  }
}

/** Riavvia un'animazione CSS su un elemento (anche se è già stata fatta). */
export function replay(el: Element | null, cls: string) {
  if (!el || reducedMotion()) return
  el.classList.remove(cls)
  void (el as HTMLElement).offsetWidth
  el.classList.add(cls)
  el.addEventListener('animationend', () => el.classList.remove(cls), { once: true })
}

/** Frasi per il nome della casa. */
export const HOUSE_LINES = [
  'Casa dolce casa.',
  'Qui si sta bene.',
  'Chi lava i piatti stasera?',
  'Il divano ti aspetta.',
  'Le piante ringraziano.',
  'Oggi la casa brilla.',
  'Chi ha lasciato la luce accesa?',
  'Si mangia alle otto?',
  'Pantofole pronte.',
  'Ricordati di chiudere a chiave.',
]

export function pickLine(prev?: string): string {
  const list = HOUSE_LINES.filter((l) => l !== prev)
  return list[Math.floor(Math.random() * list.length)]
}
