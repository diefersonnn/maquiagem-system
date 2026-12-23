/**
 * Datas no fuso do aparelho. Funções puras.
 *
 * Regra principal: um dia digitado ("2026-12-12") vira o dia LOCAL ao meio-dia.
 * new Date('2026-12-12') seria meia-noite em UTC, que no Brasil é 21h do dia anterior.
 */
import { addDays, differenceInCalendarDays, differenceInMinutes, format, isSameDay, startOfDay } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { capitalize } from './text'

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_RE = /^(\d{1,2}):(\d{2})$/

/** "2026-12-12" (valor de <input type="date">) → 12/12/2026 às 12:00, no fuso local. */
export function parseDateInput(value: string): Date | null {
  const m = DATE_RE.exec(value.trim())
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2]) - 1
  const day = Number(m[3])
  const date = new Date(year, month, day, 12, 0, 0, 0)
  // Recusa 31/02 e afins (o Date "corrigiria" para março)
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) return null
  return date
}

/** "09:30" → { hours: 9, minutes: 30 } */
export function parseTimeInput(value: string): { hours: number; minutes: number } | null {
  const m = TIME_RE.exec(value.trim())
  if (!m) return null
  const hours = Number(m[1])
  const minutes = Number(m[2])
  if (hours > 23 || minutes > 59) return null
  return { hours, minutes }
}

/** Dia + hora digitados → Date local. */
export function combineDateTime(dateValue: string, timeValue: string): Date | null {
  const day = parseDateInput(dateValue)
  const time = parseTimeInput(timeValue)
  if (!day || !time) return null
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.hours, time.minutes, 0, 0)
}

export function atNoon(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0)
}

export function withTime(day: Date, hours: number, minutes: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes, 0, 0)
}

/** Para preencher <input type="date"> */
export function toDateInput(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

/** Para preencher <input type="time"> */
export function toTimeInput(date: Date): string {
  return format(date, 'HH:mm')
}

export function isUtcMidnight(date: Date): boolean {
  return date.getUTCHours() === 0 && date.getUTCMinutes() === 0
    && date.getUTCSeconds() === 0 && date.getUTCMilliseconds() === 0
}

/**
 * Dia que deve aparecer para um lançamento ou compra.
 *
 * Lançamentos e compras antigos, sem atendimento, foram gravados com new Date('aaaa-mm-dd'):
 * meia-noite em UTC, que no Brasil aparece como o dia anterior. Esses são exibidos pelo dia em UTC,
 * sem regravar nada no banco. Receitas de atendimento usam o horário real do atendimento
 * (há atendimento real às 21h, que é meia-noite em UTC), então nunca entram nessa regra.
 */
export function effectiveDay(date: Date, fromAppointment: boolean): Date {
  if (fromAppointment || !isUtcMidnight(date)) return date
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12, 0, 0, 0)
}

/** "sábado, 12 de dezembro" */
export function longDay(date: Date): string {
  return format(date, "EEEE, d 'de' MMMM", { locale: ptBR })
}

/** "12/12" */
export function shortDate(date: Date): string {
  return format(date, 'dd/MM')
}

/** "Hoje", "Ontem", "Amanhã" ou "Sex, 11/12" */
export function relativeDay(date: Date, now: Date): string {
  const diff = differenceInCalendarDays(date, now)
  if (diff === 0) return 'Hoje'
  if (diff === -1) return 'Ontem'
  if (diff === 1) return 'Amanhã'
  // EEEEEE = forma curta do date-fns em português ("qui"); EEE seria "quinta". O date-fns escreve "sab", sem acento
  return capitalize(format(date, 'EEEEEE, dd/MM', { locale: ptBR }).replace(/^sab\b/, 'sáb'))
}

/** "Dezembro" (ou "Dezembro de 2025" quando não é o ano corrente) */
export function monthLabel(date: Date, now: Date): string {
  const label = capitalize(format(date, 'MMMM', { locale: ptBR }))
  return date.getFullYear() === now.getFullYear() ? label : `${label} de ${date.getFullYear()}`
}

export function greeting(now: Date): string {
  const h = now.getHours()
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}

/** "Boa tarde, Ana Paula": o nome inteiro, do jeito que está em Ajustes, sem espaços sobrando */
export function greetingTitle(now: Date, name: string): string {
  const clean = name.trim().replace(/\s+/g, ' ')
  return clean ? `${greeting(now)}, ${clean}` : greeting(now)
}

/** "em 25 min", "em 1 h 10 min", "agora", "começou há 20 min" */
export function untilLabel(date: Date, now: Date): string {
  const minutes = differenceInMinutes(date, now)
  if (minutes > 0) {
    if (minutes < 60) return `em ${minutes} min`
    const h = Math.floor(minutes / 60)
    const m = minutes % 60
    return m ? `em ${h} h ${m} min` : `em ${h} h`
  }
  if (minutes === 0) return 'agora'
  return `começou há ${-minutes} min`
}

export function daysBetween(earlier: Date, later: Date): number {
  return differenceInCalendarDays(later, earlier)
}

/** Primeiro sábado depois de amanhã (74% dos atendimentos são aos sábados). */
export function nextSaturdayAfterTomorrow(now: Date): Date {
  let day = addDays(startOfDay(now), 2)
  while (day.getDay() !== 6) day = addDays(day, 1)
  return day
}

export { isSameDay, startOfDay }
