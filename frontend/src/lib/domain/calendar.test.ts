import { describe, expect, it } from 'vitest'
import { calendarIcs, eventIcs, foldLine, icsText } from './calendar'

const event = {
  id: 'apt123',
  start: new Date('2026-12-26T13:00:00Z'),
  minutes: 90,
  title: 'Ana Souza · Noiva, com penteado',
  description: 'R$ 650,50\nChega 30 min antes',
  alarmMinutes: 60,
}

describe('eventIcs', () => {
  const ics = eventIcs(event, new Date('2026-12-22T10:00:00Z'))
  it('tem início, fim pela duração e id fixo', () => {
    expect(ics).toContain('DTSTART:20261226T130000Z')
    expect(ics).toContain('DTEND:20261226T143000Z')
    expect(ics).toContain('UID:apt123@agenda')
    expect(ics).toContain('DTSTAMP:20261222T100000Z')
  })
  it('escapa vírgula e quebra de linha', () => {
    expect(ics).toContain('SUMMARY:Ana Souza · Noiva\\, com penteado')
    expect(ics).toContain('DESCRIPTION:R$ 650\\,50\\nChega 30 min antes')
  })
  it('lembrete antes do início', () => {
    expect(ics).toContain('TRIGGER:-PT60M')
  })
  it('sem lembrete, sem alarme', () => {
    expect(eventIcs({ ...event, alarmMinutes: 0 }, new Date())).not.toContain('VALARM')
  })
  it('linhas terminam em CRLF e começam e fecham o calendário', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })
})

describe('icsText e foldLine', () => {
  it('escapa barra e ponto e vírgula', () => {
    expect(icsText('a;b\\c')).toBe('a\\;b\\\\c')
  })
  it('quebra linhas longas sem passar de 75 bytes, sem cortar acento', () => {
    const folded = foldLine(`SUMMARY:${'ção'.repeat(40)}`)
    for (const part of folded.split('\r\n')) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75)
    expect(folded.split('\r\n ').join('')).toBe(`SUMMARY:${'ção'.repeat(40)}`)
  })
})

describe('calendarIcs', () => {
  const now = new Date('2026-12-22T10:00:00Z')
  const second = { ...event, id: 'apt456', start: new Date('2026-12-27T15:00:00Z'), alarmMinutes: 0 }
  const ics = calendarIcs([event, second], now)
  it('põe todos os atendimentos num calendário só', () => {
    expect(ics.match(/BEGIN:VCALENDAR/g)).toHaveLength(1)
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(ics).toContain('UID:apt123@agenda')
    expect(ics).toContain('UID:apt456@agenda')
    expect(ics).toContain('DTSTART:20261227T150000Z')
  })
  it('cada um com o próprio lembrete', () => {
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(1)
  })
  it('um atendimento só dá o mesmo arquivo de antes', () => {
    expect(calendarIcs([event], now)).toBe(eventIcs(event, now))
  })
})
