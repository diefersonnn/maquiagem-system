'use client'

import { format } from 'date-fns'
import type { AppointmentView } from '@/types'
import { cn, formatCurrency, formatTime } from '@/lib/utils'
import { isOpen } from '@/lib/domain/status'
import { relativeDay } from '@/lib/domain/dates'
import StatusTag from './StatusTag'

/**
 * Uma linha de atendimento: hora, cliente, serviço e valor. Toque abre o detalhe.
 * No celular, o valor e a situação ficam embaixo, para o nome da cliente aparecer inteiro.
 * showDay: true mostra "Amanhã", "Sáb, 19/12"; 'date' mostra a data completa (histórico).
 */
export default function AppointmentRow({
  apt, now, onOpen, showDay, hideClient, className,
}: {
  apt: AppointmentView
  now: Date
  onOpen: () => void
  showDay?: boolean | 'date'
  /** Na ficha da cliente, o nome já está no topo: mostra o serviço no lugar */
  hideClient?: boolean
  className?: string
}) {
  const open = isOpen(apt.status)
  const passed = apt.date.getTime() < now.getTime()
  const notes: string[] = hideClient ? [] : [apt.serviceLabel]
  if (apt.deposit > 0) notes.push(`sinal ${formatCurrency(apt.deposit)}`)
  if (apt.status === 'SCHEDULED' && !passed) notes.push('sem confirmar')
  if (hideClient && apt.notes) notes.push(apt.notes)

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn('flex items-start sm:items-center gap-3 w-full min-h-[68px] px-4 py-3 text-left transition-colors hover:bg-ink/[.03] active:bg-ink/[.06]', className)}
    >
      <div className={cn('shrink-0', showDay === 'date' ? 'w-[76px]' : showDay ? 'w-[68px]' : 'w-[60px]')}>
        {showDay && (
          <p className="text-[13px] text-muted leading-tight whitespace-nowrap">
            {showDay === 'date' ? format(apt.date, 'dd/MM/yy') : relativeDay(apt.date, now)}
          </p>
        )}
        <p className="font-display text-[19px] font-semibold num leading-tight">{formatTime(apt.date)}</p>
        {apt.duration ? (
          <p className="text-[13px] text-muted num leading-tight">até {formatTime(new Date(apt.date.getTime() + apt.duration * 60_000))}</p>
        ) : null}
      </div>
      <div className="flex-1 min-w-0 sm:flex sm:items-center sm:gap-3">
        <div className="sm:flex-1 min-w-0">
          <p className={cn('font-semibold leading-snug line-clamp-2 break-words', apt.status === 'CANCELLED' && 'line-through text-muted')}>
            {hideClient ? apt.serviceLabel : apt.clientLabel}
          </p>
          {/* Mais de uma linha: "sem confirmar" e o sinal ficam no fim e não podem sumir */}
          {notes.length > 0 && <p className="text-[14px] text-muted line-clamp-3 sm:line-clamp-2 break-words">{notes.join(' · ')}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5 sm:mt-0 sm:flex-col sm:items-end shrink-0">
          <span className="font-semibold num">{formatCurrency(apt.value)}</span>
          {open && passed
            ? <span className="tag bg-goldbg text-goldink">Sem desfecho</span>
            : apt.status !== 'SCHEDULED' && <StatusTag status={apt.status} />}
        </div>
      </div>
    </button>
  )
}
