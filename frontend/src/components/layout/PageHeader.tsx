import { AccountButton } from './AccountSheet'

/** Título da tela com o avatar da conta à direita (no computador a conta fica na barra lateral). */
export default function PageHeader({
  title, eyebrow, subtitle, actions, before,
}: {
  title: React.ReactNode
  eyebrow?: React.ReactNode
  /** Embaixo do título: a data, por exemplo */
  subtitle?: React.ReactNode
  actions?: React.ReactNode
  before?: React.ReactNode
}) {
  return (
    <header className="flex items-start gap-2 pt-4 pb-5">
      {before}
      <div className="flex-1 min-w-0">
        {eyebrow && <p className="text-[15px] text-muted">{eyebrow}</p>}
        <h1 className="font-display font-semibold text-[min(30px,10vw)] leading-[1.1] tracking-[-0.01em] break-words hyphens-auto">{title}</h1>
        {subtitle && <p className="text-[15px] text-muted mt-0.5">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {actions}
        <AccountButton className="lg:hidden" />
      </div>
    </header>
  )
}
