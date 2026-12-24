'use client'

/** Peças pequenas e reaproveitadas: avatar, abas, estados de carregamento e vazio, interruptor. */
import { useEffect, useRef, useState } from 'react'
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
  // Fundo que desliza até a aba marcada. Até medir (primeiro desenho), a própria aba pinta o fundo.
  const wrap = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState<{ left: number; width: number; animate: boolean } | null>(null)
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const measure = () => {
      const tab = el.querySelector<HTMLElement>('[aria-selected="true"]')
      setPill(prev => tab ? { left: tab.offsetLeft, width: tab.offsetWidth, animate: prev !== null } : null)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [value, options.length])

  return (
    <div ref={wrap} role="tablist" aria-label={label} className={cn('relative isolate flex gap-1 p-1 rounded-full bg-ink/[.06] overflow-x-auto [scrollbar-width:none]', className)}>
      {pill && (
        <span
          aria-hidden
          className={cn('absolute top-1 bottom-1 left-0 -z-10 rounded-full bg-card shadow-card', pill.animate && 'transition-[transform,width] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]')}
          style={{ width: pill.width, transform: `translateX(${pill.left}px)` }}
        />
      )}
      {/* Não escolhida: text-ink/70 em vez de text-muted, que ficava abaixo de 4,5:1 sobre o fundo cinza */}
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            // shrink-0: com a letra aumentada, as abas rolam de lado em vez de alargar a tela
            'flex-1 shrink-0 min-h-12 rounded-full text-[15px] font-semibold transition whitespace-nowrap',
            dense ? 'px-1.5' : 'px-3',
            value === o.value ? cn('text-ink', !pill && 'bg-card shadow-card') : 'text-ink/70 hover:text-ink',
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

/** Contorno da lista enquanto lê do banco, no formato das linhas de atendimento. */
export function ListSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('card divide-y divide-line overflow-hidden', className)} role="status" aria-label="Carregando…">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 min-h-[68px] px-4 py-3">
          <span className="skeleton h-5 w-[52px] shrink-0" />
          <span className="flex-1 space-y-2">
            <span className="skeleton block h-4" style={{ width: `${70 - i * 12}%` }} />
            <span className="skeleton block h-3.5 w-1/3" />
          </span>
        </div>
      ))}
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

/**
 * Interruptor: o trilho tem 32 px de altura, a área de toque tem 48 px. Com `id`, o texto ao lado
 * vira um <label htmlFor={id}>, e tocar nele também liga e desliga.
 */
export function Switch({ checked, onChange, label, id }: { checked: boolean; onChange: (v: boolean) => void; label: string; id?: string }) {
  return (
    <button
      id={id}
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
