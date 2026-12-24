import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { format, isValid, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const whole = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const cents = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** R$ 150 ou R$ 150,50 (sem ",00" à toa). Valor quebrado aparece como R$ 0. */
export function formatCurrency(value: number | null | undefined): string {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : 0
  return Math.abs(n - Math.round(n)) < 0.005 ? whole.format(Math.round(n)) : cents.format(n)
}

/** Tamanho do número grande do Caixa: cabe numa linha até num celular de 360 px ("R$ 123.456,78" fica menor). */
export function heroNumberClass(text: string): string {
  return text.length <= 10 ? 'text-[48px]' : text.length <= 12 ? 'text-[40px]' : 'text-[34px]'
}

export function formatDate(date: string | Date | null | undefined, fmt = 'dd/MM/yyyy'): string {
  if (!date) return '-'
  try {
    const d = typeof date === 'string' ? parseISO(date) : date
    if (!isValid(d)) return '-'
    return format(d, fmt, { locale: ptBR })
  } catch {
    return '-'
  }
}

export function formatDateTime(date: string | Date | null | undefined): string {
  return formatDate(date, "dd/MM/yyyy 'às' HH:mm")
}

export function formatTime(date: string | Date | null | undefined): string {
  return formatDate(date, 'HH:mm')
}

/** Hora em que o atendimento termina ("15:30"), ou '' sem duração. */
export function endTime(apt: { date: Date; duration?: number | null }): string {
  return apt.duration ? formatTime(new Date(apt.date.getTime() + apt.duration * 60_000)) : ''
}
