import { useEffect, useState } from 'react'
import { Button, Card } from '../../components/ui'
import { canPromptInstall, isIOS, isStandalone, onInstallChange, promptInstall } from '../../lib/install'

export default function Install() {
  const [, force] = useState(0)
  useEffect(() => onInstallChange(() => force((n) => n + 1)), [])

  let body
  if (isStandalone()) body = <p className="text-[15px] text-soft">Convivo è già installato su questo dispositivo.</p>
  else if (canPromptInstall()) body = (
    <>
      <p className="text-[15px] text-soft">Aggiungi Convivo alla schermata Home: si apre a tutto schermo, come un’app.</p>
      <Button onClick={() => void promptInstall()} className="sm:self-start">Installa Convivo</Button>
    </>
  )
  else if (isIOS()) body = (
    <ol className="flex list-decimal flex-col gap-2 pl-5 text-[15px] text-soft">
      <li>Apri Convivo in Safari.</li>
      <li>Tocca il pulsante Condividi (il quadrato con la freccia).</li>
      <li>Scegli «Aggiungi alla schermata Home» e poi «Aggiungi».</li>
    </ol>
  )
  else body = (
    <p className="text-[15px] leading-relaxed text-soft">
      Apri il menu del browser e scegli «Installa app» o «Aggiungi alla schermata Home». Su iPhone usa Safari e il pulsante Condividi.
    </p>
  )

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h2 className="hidden text-[26px] font-bold md:block">Installa sul telefono</h2>
      <Card className="flex flex-col gap-3">{body}</Card>
    </div>
  )
}
