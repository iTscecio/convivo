import { useEffect, useState } from 'react'
import { Button } from '../../components/ui'
import { clearLog, logText, onLogChange, readLog } from '../../lib/log'

export default function Log() {
  const [list, setList] = useState(readLog)
  const [copied, setCopied] = useState(false)
  useEffect(() => onLogChange(() => setList(readLog())), [])
  const when = (iso: string) => new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  const copy = async () => { try { await navigator.clipboard.writeText(logText()); setCopied(true) } catch { /* niente */ } }

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <h2 className="hidden text-[26px] font-bold md:block">Log</h2>
      <p className="text-[14px] text-mute">Errori e avvisi di questo dispositivo, senza dati personali.</p>
      {list.length === 0 ? (
        <p className="pt-8 text-center text-[15px] text-soft">Nessun errore.</p>
      ) : (
        <>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={copy}>{copied ? 'Copiato' : 'Copia'}</Button>
            <Button variant="ghost" onClick={clearLog}>Svuota</Button>
          </div>
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
            {list.map((e, i) => (
              <li key={i} className="flex flex-col gap-0.5 px-4 py-3">
                <span className={`text-[12px] font-semibold ${e.level === 'errore' ? 'text-danger' : 'text-[#EDCB74]'}`}>
                  {e.level} · {e.where} · {when(e.at)} · {e.version}
                </span>
                <span className="select-text text-[14px] [overflow-wrap:anywhere]">{e.msg}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
