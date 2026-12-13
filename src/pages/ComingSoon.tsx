import { PageHeader } from '../components/ui'

export default function ComingSoon({ title }: { title: string }) {
  return (
    <div className="min-h-dvh">
      <PageHeader title={title} />
      <main className="mx-auto flex max-w-md flex-col items-center gap-2 px-6 pt-24 text-center">
        <h2 className="text-[20px] font-bold">In arrivo</h2>
        <p className="text-[15px] leading-relaxed text-soft">Questa sezione arriva nelle prossime versioni di Convivo.</p>
      </main>
    </div>
  )
}
