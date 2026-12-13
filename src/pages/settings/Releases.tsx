import { RELEASES, releaseDate } from '../../lib/releases'

export function ReleaseList() {
  return (
    <div className="flex flex-col gap-5">
      {RELEASES.map((r) => (
        <section key={r.version} className="flex flex-col gap-2">
          <h3 className="text-[15px] font-bold">Convivo {r.version} <span className="font-normal text-mute">· {releaseDate(r.date)}</span></h3>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-[15px] text-soft">
            {r.items.map((i) => <li key={i}>{i}</li>)}
          </ul>
        </section>
      ))}
    </div>
  )
}

export default function Releases() {
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h2 className="hidden text-[26px] font-bold md:block">Novità</h2>
      <ReleaseList />
    </div>
  )
}
