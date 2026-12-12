'use client'

/** Peças pequenas e reaproveitadas: avatar, abas, estados de carregamento e vazio, interruptor. */
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { initials } from '@/lib/domain/text'

export function Avatar({ name, size = 44, className }: { name: string; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('inline-flex items-center justify-center rounded-full bg-soft text-brand font-bold shrink-0 select-none', className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
    >
      {initials(name)}
    </span>
  )
}

export function Segmented<T extends string>({
  value, onChange, options, label, className, dense,
}: {
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
  label: string
  className?: string
  /** Menos respiro lateral, para caber 4 opções num celular */
  dense?: boolean
}) {
  return (
    <div role="tablist" aria-label={label} className={cn('flex gap-1 p-1 rounded-full bg-ink/[.06]', className)}>
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'flex-1 min-h-12 rounded-full text-[15px] font-semibold transition whitespace-nowrap',
            dense ? 'px-1.5' : 'px-3',
            value === o.value ? 'bg-card text-ink shadow-card' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Loading({ label = 'Carregando…', className }: { label?: string; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 py-16 text-muted', className)} role="status">
      <span className="w-8 h-8 rounded-full border-[3px] border-brand border-t-transparent animate-spin" />
      <span className="text-[15px]">{label}</span>
    </div>
  )
}

export function EmptyState({
  icon: Icon, title, text, action, className,
}: {
  icon: LucideIcon
  title: string
  text?: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center text-center gap-2 px-6 py-10', className)}>
      <span className="w-14 h-14 rounded-full bg-soft text-brand flex items-center justify-center mb-1">
        <Icon size={26} />
      </span>
      <p className="font-semibold text-[17px]">{title}</p>
      {text && <p className="text-[15px] text-muted max-w-xs">{text}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div className="card p-6 text-center space-y-3" role="alert">
      <p className="font-semibold">Não foi possível carregar</p>
      <p className="text-[15px] text-muted">{message ?? 'Verifique a internet e tente de novo.'}</p>
      <button className="btn-outline" onClick={onRetry ?? (() => window.location.reload())}>Tentar de novo</button>
    </div>
  )
}

/** Interruptor: o trilho tem 32 px de altura, a área de toque tem 48 px. */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center justify-center min-h-12 px-1 shrink-0 rounded-full"
    >
      <span className={cn('relative inline-flex h-8 w-14 items-center rounded-full transition', checked ? 'bg-brand' : 'bg-ink/15')}>
        <span className={cn('inline-block h-6 w-6 rounded-full bg-card shadow transition-transform', checked ? 'translate-x-7' : 'translate-x-1')} />
      </span>
    </button>
  )
}

/** Título de seção dentro das telas. */
export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 mt-7 mb-2.5">
      <h2 className="eyebrow">{children}</h2>
      {action}
    </div>
  )
}
