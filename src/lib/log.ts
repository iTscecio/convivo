// Registro di errori e avvisi, salvato solo su questo dispositivo (Impostazioni › Log).
// Non si scrivono mai nomi, email o numeri lunghi: solo cosa è successo e il messaggio tecnico.
export type LogEntry = { at: string; level: 'errore' | 'avviso'; where: string; msg: string; version: string }

const KEY = 'convivo.log'
const MAX = 200
const IGNORE = /ResizeObserver|Script error\.?$|Load failed$|AbortError/i
const listeners = new Set<() => void>()

export function cleanText(s: unknown, n = 400): string {
  return String(s ?? '').replace(/\s+/g, ' ').trim()
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<email>')
    .replace(/\b[0-9a-f]{32,}\b/gi, '<codice>')
    .replace(/\d[\d .]{7,}\d/g, '<numero>')
    .slice(0, n)
}

export function readLog(): LogEntry[] {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : [] } catch { return [] }
}

export function addLog(level: LogEntry['level'], where: string, msg: unknown) {
  const text = cleanText(msg)
  if (!text || IGNORE.test(text)) return
  const e: LogEntry = { at: new Date().toISOString(), level, where: cleanText(where, 80), msg: text, version: __APP_VERSION__ }
  try { localStorage.setItem(KEY, JSON.stringify([e, ...readLog()].slice(0, MAX))) } catch { /* spazio finito */ }
  listeners.forEach((l) => l())
}

export function clearLog() {
  try { localStorage.removeItem(KEY) } catch { /* niente */ }
  listeners.forEach((l) => l())
}

export const onLogChange = (l: () => void) => (listeners.add(l), () => void listeners.delete(l))

export function logText(): string {
  return readLog().map((e) => `${e.at} · ${e.version} · ${e.level} · ${e.where}: ${e.msg}`).join('\n')
}

/** Errori non gestiti della pagina. */
export function installLogHandlers() {
  window.addEventListener('error', (e) => addLog('errore', location.pathname, e.message))
  window.addEventListener('unhandledrejection', (e) => addLog('errore', location.pathname, (e.reason as Error)?.message ?? e.reason))
}
