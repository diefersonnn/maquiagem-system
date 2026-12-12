import type { AppointmentStatus } from '@/types'

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  SCHEDULED: 'Agendado',
  CONFIRMED: 'Confirmado',
  COMPLETED: 'Feito',
  CANCELLED: 'Cancelado',
  NO_SHOW: 'Faltou',
}

export const ALL_STATUSES: AppointmentStatus[] = ['SCHEDULED', 'CONFIRMED', 'COMPLETED', 'NO_SHOW', 'CANCELLED']

/** Ainda sem desfecho: precisa de Feito, Faltou ou Cancelado. */
export const OPEN_STATUSES: AppointmentStatus[] = ['SCHEDULED', 'CONFIRMED']

export function isOpen(status: AppointmentStatus): boolean {
  return status === 'SCHEDULED' || status === 'CONFIRMED'
}

/** Ocupa o horário e entra no previsto (não foi cancelado nem houve falta). */
export function isActive(status: AppointmentStatus): boolean {
  return status !== 'CANCELLED' && status !== 'NO_SHOW'
}

export function isAppointmentStatus(value: unknown): value is AppointmentStatus {
  return typeof value === 'string' && (ALL_STATUSES as string[]).includes(value)
}

/**
 * Status de um atendimento novo: se o horário já passou, ele está sendo registrado depois
 * de acontecer (55% dos casos reais) e já nasce como Feito.
 */
export function initialStatus(date: Date, now: Date): AppointmentStatus {
  return date.getTime() < now.getTime() ? 'COMPLETED' : 'SCHEDULED'
}
