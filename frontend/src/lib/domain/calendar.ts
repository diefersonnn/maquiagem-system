/**
 * Atendimento como evento de calendário (.ics), para pôr na agenda do celular sem servidor nenhum:
 * o arquivo abre no Google Agenda e no Calendário do iPhone. Funções puras.
 */

export interface CalendarEvent {
  /** Id fixo do atendimento: abrir o arquivo de novo atualiza o mesmo evento em vez de duplicar */
  id: string
  start: Date
  minutes: number
  title: string
  description?: string
  /** Lembrete antes do início, em minutos (0 = sem lembrete) */
  alarmMinutes?: number
}

/** 2026-12-22T13:00:00Z vira 20261222T130000Z */
function utc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

/** Escapa o texto como o formato pede (barra, ponto e vírgula, vírgula e quebra de linha). */
export function icsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Linhas de no máximo 75 bytes, como o formato pede (as seguintes começam com espaço). */
export function foldLine(line: string): string {
  const bytes = new TextEncoder()
  const parts: string[] = []
  let current = ''
  for (const char of line) {
    const limit = parts.length === 0 ? 75 : 74
    if (bytes.encode(current + char).length > limit) {
      parts.push(current)
      current = char
    } else {
      current += char
    }
  }
  parts.push(current)
  return parts.join('\r\n ')
}

function eventLines(event: CalendarEvent, stamp: string): string[] {
  const end = new Date(event.start.getTime() + event.minutes * 60_000)
  return [
    'BEGIN:VEVENT',
    `UID:${event.id}@agenda`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${utc(event.start)}`,
    `DTEND:${utc(end)}`,
    `SUMMARY:${icsText(event.title)}`,
    ...(event.description ? [`DESCRIPTION:${icsText(event.description)}`] : []),
    ...(event.alarmMinutes ? [
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsText(event.title)}`,
      `TRIGGER:-PT${event.alarmMinutes}M`,
      'END:VALARM',
    ] : []),
    'END:VEVENT',
  ]
}

/**
 * Vários atendimentos num arquivo só: o Calendário do iPhone oferece "Adicionar todos"
 * e o Calendário Samsung salva todos com um toque.
 */
export function calendarIcs(events: CalendarEvent[], now: Date): string {
  const stamp = utc(now)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Agenda//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events.flatMap(event => eventLines(event, stamp)),
    'END:VCALENDAR',
  ]
  return lines.map(foldLine).join('\r\n') + '\r\n'
}

export function eventIcs(event: CalendarEvent, now: Date): string {
  return calendarIcs([event], now)
}
