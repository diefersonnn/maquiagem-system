import { AccountButton } from './AccountSheet'

/** Título da tela com o avatar da conta à direita (no computador a conta fica na barra lateral). */
export default function PageHeader({
  title, eyebrow, actions, before,
}: {
  title: React.ReactNode
  eyebrow?: React.ReactNode
  actions?: React.ReactNode
  before?: React.ReactNode
}) {
  return (
    <header className="flex items-start gap-2 pt-4 pb-5">
      {before}
      <div className="flex-1 min-w-0">
        {eyebrow && <p className="text-[15px] text-muted">{eyebrow}</p>}
        <h1 className="font-display font-semibold text-[30px] leading-[1.1] tracking-[-0.01em] break-words">{title}</h1>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {actions}
        <AccountButton className="lg:hidden" />
      </div>
    </header>
  )
}
