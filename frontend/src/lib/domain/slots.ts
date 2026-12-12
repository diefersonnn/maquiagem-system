/** Horários livres e conflitos de agenda. Funções puras. */
import type { AppointmentStatus } from '@/types'
import { isActive } from './status'
import { withTime } from './dates'

export interface Busy {
  id?: string
  date: Date
  status: AppointmentStatus
}

/**
 * Outro atendimento a menos de `intervalMinutes` deste horário (cancelados e faltas não contam).
 * Exatamente no intervalo mínimo não é conflito: 09:00 e 09:45 com intervalo de 45 min podem.
 */
export function findConflict<T extends Busy>(date: Date, busy: T[], intervalMinutes: number, excludeId?: string): T | null {
  if (intervalMinutes <= 0) return null
  const limit = intervalMinutes * 60_000
  return busy.find(b =>
    (excludeId === undefined || b.id !== excludeId)
    && isActive(b.status)
    && Math.abs(b.date.getTime() - date.getTime()) < limit,
  ) ?? null
}

/** Horários sugeridos para um dia: de 30 em 30 min, sem os que conflitam. */
export function freeSlots(
  day: Date,
  busy: Busy[],
  intervalMinutes: number,
  opts: { fromHour?: number; toHour?: number; stepMinutes?: number; excludeId?: string } = {},
): Date[] {
  const { fromHour = 6, toHour = 21, stepMinutes = 30, excludeId } = opts
  const slots: Date[] = []
  for (let minutes = fromHour * 60; minutes <= toHour * 60; minutes += stepMinutes) {
    const slot = withTime(day, Math.floor(minutes / 60), minutes % 60)
    if (!findConflict(slot, busy, intervalMinutes, excludeId)) slots.push(slot)
  }
  return slots
}

/**
 * Buracos entre atendimentos do mesmo dia onde cabe mais um ("Livre · 45 min · Encaixar").
 * O primeiro horário livre começa `intervalMinutes` depois do atendimento anterior.
 */
export function dayGaps(busy: Busy[], intervalMinutes: number): { start: Date; minutes: number }[] {
  if (intervalMinutes <= 0) return []
  const times = busy.filter(b => isActive(b.status)).map(b => b.date.getTime()).sort((a, b) => a - b)
  const gaps: { start: Date; minutes: number }[] = []
  for (let i = 0; i < times.length - 1; i++) {
    const start = times[i] + intervalMinutes * 60_000
    const minutes = Math.round((times[i + 1] - start) / 60_000)
    if (minutes >= intervalMinutes) gaps.push({ start: new Date(start), minutes })
  }
  return gaps
}

/** Pontinhos de carga na faixa da semana: 0 a 3. */
export function loadDots(count: number): 0 | 1 | 2 | 3 {
  if (count <= 0) return 0
  if (count <= 2) return 1
  if (count <= 5) return 2
  return 3
}

/** Intensidade do mapa de calor do mês: 0 a 4. */
export function heatLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0
  if (count <= 2) return 1
  if (count <= 5) return 2
  if (count <= 9) return 3
  return 4
}
