/** Último acesso da profissional ao app, que o suporte vê na lista de espaços. Regras puras. */
import { differenceInCalendarDays, format } from 'date-fns'

/** Grava de novo só depois disso, para poupar gravações. */
export const ACCESS_RECORD_MINUTES = 60

/** Grava quando não há registro ou o último tem mais de 1 hora (para os dois lados, se o relógio do aparelho estiver errado). */
export function shouldRecordAccess(last: Date | null, now: Date): boolean {
  return !last || Math.abs(now.getTime() - last.getTime()) >= ACCESS_RECORD_MINUTES * 60_000
}

/** "Último acesso hoje, 14:20", "ontem, 09:10", "há 5 dias", "em 12/03/2026" */
export function lastAccessLabel(last: Date | null, now: Date): string {
  if (!last) return 'Sem registro de acesso'
  const days = differenceInCalendarDays(now, last)
  if (days <= 0) return `Último acesso hoje, ${format(last, 'HH:mm')}`
  if (days === 1) return `Último acesso ontem, ${format(last, 'HH:mm')}`
  if (days < 30) return `Último acesso há ${days} dias`
  return `Último acesso em ${format(last, 'dd/MM/yyyy')}`
}
