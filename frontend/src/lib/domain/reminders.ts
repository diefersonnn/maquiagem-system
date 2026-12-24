import { addDays, isSameDay, startOfDay } from 'date-fns'

/**
 * Lembrar as clientes de amanhã, uma de cada vez. Entram só os atendimentos de amanhã ainda
 * Agendados: quem já confirmou sai da fila. "Próxima" pula a cliente só até o fim do dia.
 */
export function tomorrowToRemind<T extends { id: string; date: Date; status: string }>(appointments: T[], now: Date): T[] {
  const tomorrow = addDays(startOfDay(now), 1)
  return appointments
    .filter(a => a.status === 'SCHEDULED' && isSameDay(a.date, tomorrow))
    .sort((a, b) => a.date.getTime() - b.date.getTime())
}

/** A próxima da fila: a primeira que não foi pulada. */
export function nextToRemind<T extends { id: string }>(queue: T[], skipped: string[]): T | null {
  return queue.find(a => !skipped.includes(a.id)) ?? null
}
