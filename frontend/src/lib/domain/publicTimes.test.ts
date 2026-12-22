import { describe, expect, it } from 'vitest'
import { cleanTimes, timeMessage, timeParts, timesByDay, upcomingTimes } from './publicTimes'

describe('horários da página', () => {
  it('confere formato, tira repetidos e ordena', () => {
    expect(cleanTimes(['2026-12-24T14:00-03:00', '2026-12-24T09:00-03:00', '2026-12-24T14:00-03:00']))
      .toEqual(['2026-12-24T09:00-03:00', '2026-12-24T14:00-03:00'])
    expect(() => cleanTimes('x')).toThrow('inválida')
    expect(() => cleanTimes(['2026-12-24 14:00'])).toThrow('formato')
    expect(() => cleanTimes([{ nome: 'Ana' }])).toThrow('formato')
    expect(() => cleanTimes(Array(201).fill('2026-12-24T14:00-03:00'))).toThrow('200')
  })

  it('mostra só o que ainda vai acontecer, nos próximos dias', () => {
    const now = Date.parse('2026-12-22T12:00:00-03:00')
    const list = ['2026-12-22T12:30-03:00', '2026-12-22T14:00-03:00', '2027-01-20T10:00-03:00']
    expect(upcomingTimes(list, now)).toEqual(['2026-12-22T14:00-03:00'])
  })

  it('dia e hora como a profissional marcou, em qualquer fuso', () => {
    expect(timeParts('2026-12-24T14:00-03:00')).toMatchObject({ date: '24/12', time: '14:00', weekday: 'Qui', longWeekday: 'quinta' })
    const days = timesByDay(['2026-12-24T09:00-03:00', '2026-12-24T14:00-03:00', '2026-12-26T10:00-03:00'])
    expect(days.map(d => [d.label, d.times.length])).toEqual([['Qui, 24/12', 2], ['Sáb, 26/12', 1]])
    expect(timeMessage(days[1].times[0])).toBe('Oi! Vi a sua página e queria marcar um horário para sábado, 26/12, às 10:00. Ainda está livre?')
  })
})
