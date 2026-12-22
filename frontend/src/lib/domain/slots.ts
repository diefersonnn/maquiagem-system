/** Horários livres e conflitos de agenda. Funções puras. */
import type { AppointmentStatus } from '@/types'
import { isActive } from './status'
import { withTime } from './dates'

export interface Busy {
  id?: string
  date: Date
  status: AppointmentStatus
  /** Quanto tempo o atendimento ocupa, em minutos. Sem duração (antigos), ocupa o intervalo de Ajustes */
  duration?: number | null
}

/** Duração válida de um serviço ou atendimento: de 5 min a 12 h, em minutos inteiros; o resto vira sem duração. */
export function cleanDuration(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isInteger(n) && n >= 5 && n <= 720 ? n : null
}

/** 45 → "45 min", 60 → "1 h", 90 → "1 h 30" */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60
  if (h === 0) return `${m} min`
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}

/** Minutos que um atendimento ocupa: a duração dele ou, sem ela, o intervalo de Ajustes. */
export function occupiedMinutes(duration: number | null | undefined, intervalMinutes: number): number {
  return duration && duration > 0 ? duration : Math.max(0, intervalMinutes)
}

/** Quando termina: início mais o tempo que ocupa. */
export function endOf(b: Busy, intervalMinutes: number): Date {
  return new Date(b.date.getTime() + occupiedMinutes(b.duration, intervalMinutes) * 60_000)
}

/**
 * Outro atendimento ocupando o mesmo tempo (cancelados e faltas não contam). Cada um ocupa a própria
 * duração ou, sem ela, o intervalo de Ajustes: com 45 min, 09:00 e 09:45 podem; com uma noiva de 3 h
 * às 09:00, nada cabe antes do meio-dia. Encostar no fim do outro não é conflito.
 */
export function findConflict<T extends Busy>(
  date: Date, busy: T[], intervalMinutes: number, excludeId?: string, duration?: number | null,
): T | null {
  const start = date.getTime()
  const end = start + occupiedMinutes(duration, intervalMinutes) * 60_000
  return busy.find(b => {
    if ((excludeId !== undefined && b.id === excludeId) || !isActive(b.status)) return false
    const bStart = b.date.getTime()
    const bEnd = endOf(b, intervalMinutes).getTime()
    // Sem tempo nenhum dos dois lados (intervalo 0 e sem duração), nada conflita
    if (end === start && bEnd === bStart) return false
    // Um horário sem tempo (intervalo 0, sem duração) ainda conflita se cair dentro do outro
    return start < bEnd && bStart < Math.max(end, start + 1)
  }) ?? null
}

/**
 * Horários sugeridos para um dia: de 30 em 30 min, sem os que conflitam.
 * Com `range` (minutos desde a meia-noite, como o horário de trabalho), só sugere quem começa
 * depois da abertura e termina até o fim do expediente.
 */
export function freeSlots(
  day: Date,
  busy: Busy[],
  intervalMinutes: number,
  opts: {
    fromHour?: number; toHour?: number; stepMinutes?: number; excludeId?: string; duration?: number | null
    range?: { start: number; end: number }
  } = {},
): Date[] {
  const { fromHour = 6, toHour = 21, stepMinutes = 30, excludeId, duration, range } = opts
  const first = range ? Math.ceil(range.start / stepMinutes) * stepMinutes : fromHour * 60
  const last = range ? range.end - occupiedMinutes(duration, intervalMinutes) : toHour * 60
  const slots: Date[] = []
  for (let minutes = first; minutes <= last; minutes += stepMinutes) {
    const slot = withTime(day, Math.floor(minutes / 60), minutes % 60)
    if (!findConflict(slot, busy, intervalMinutes, excludeId, duration)) slots.push(slot)
  }
  return slots
}

/**
 * Buracos entre atendimentos do mesmo dia onde cabe mais um ("Livre · 45 min · Encaixar").
 * O buraco começa quando o anterior termina e precisa de pelo menos o intervalo de Ajustes.
 */
export function dayGaps(busy: Busy[], intervalMinutes: number): { start: Date; minutes: number }[] {
  if (intervalMinutes <= 0) return []
  const list = busy.filter(b => isActive(b.status)).sort((a, b) => a.date.getTime() - b.date.getTime())
  const gaps: { start: Date; minutes: number }[] = []
  let freeFrom = list.length ? endOf(list[0], intervalMinutes).getTime() : 0
  for (let i = 1; i < list.length; i++) {
    const minutes = Math.round((list[i].date.getTime() - freeFrom) / 60_000)
    if (minutes >= intervalMinutes) gaps.push({ start: new Date(freeFrom), minutes })
    freeFrom = Math.max(freeFrom, endOf(list[i], intervalMinutes).getTime())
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
