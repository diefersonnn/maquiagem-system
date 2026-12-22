import { describe, expect, it } from 'vitest'
import { cleanDuration, dayGaps, endOf, findConflict, formatDuration, freeSlots, heatLevel, loadDots, occupiedMinutes, type Busy } from './slots'
import { toTimeInput } from './dates'

const day = new Date(2026, 12 - 1, 19)
const at = (h: number, m = 0) => new Date(2026, 11, 19, h, m)

describe('findConflict', () => {
  const busy: Busy[] = [{ id: 'a', date: at(9), status: 'SCHEDULED' }]

  it('acusa outro atendimento a menos do intervalo', () => {
    expect(findConflict(at(9, 30), busy, 45)).toEqual(busy[0])
  })

  it('exatamente no intervalo mínimo pode', () => {
    expect(findConflict(at(9, 45), busy, 45)).toBeNull()
    expect(findConflict(at(8, 15), busy, 45)).toBeNull()
  })

  it('ignora cancelados, faltas, o próprio atendimento e intervalo 0', () => {
    expect(findConflict(at(9), [{ id: 'b', date: at(9), status: 'CANCELLED' }], 45)).toBeNull()
    expect(findConflict(at(9), [{ id: 'b', date: at(9), status: 'NO_SHOW' }], 45)).toBeNull()
    expect(findConflict(at(9), busy, 45, 'a')).toBeNull()
    expect(findConflict(at(9), busy, 0)).toBeNull()
  })
})

describe('duração por serviço', () => {
  const bride: Busy[] = [{ id: 'n', date: at(9), status: 'SCHEDULED', duration: 180 }]

  it('ocupa a duração; sem ela, o intervalo', () => {
    expect(occupiedMinutes(180, 45)).toBe(180)
    expect(occupiedMinutes(null, 45)).toBe(45)
    expect(occupiedMinutes(0, 45)).toBe(45)
    expect(endOf(bride[0], 45)).toEqual(at(12))
  })

  it('nada cabe dentro de um atendimento longo, e encostar no fim pode', () => {
    expect(findConflict(at(11, 30), bride, 45)).toEqual(bride[0])
    expect(findConflict(at(12), bride, 45)).toBeNull()
  })

  it('o novo atendimento também ocupa a própria duração', () => {
    // 8h com 90 min termina 9h30 e bate na noiva das 9h; com 60 min termina 9h e pode
    expect(findConflict(at(8), bride, 45, undefined, 90)).toEqual(bride[0])
    expect(findConflict(at(8), bride, 45, undefined, 60)).toBeNull()
  })

  it('com intervalo 0, a duração ainda vale', () => {
    expect(findConflict(at(10), bride, 0)).toEqual(bride[0]) // começar no meio da noiva não pode
    expect(findConflict(at(12), bride, 0)).toBeNull()
    expect(findConflict(at(8, 30), bride, 0, undefined, 30)).toBeNull()
    expect(findConflict(at(8, 31), bride, 0, undefined, 30)).toEqual(bride[0])
  })

  it('horários livres e buracos respeitam o fim real', () => {
    const slots = freeSlots(day, bride, 45, { fromHour: 8, toHour: 13, duration: 60 }).map(toTimeInput)
    expect(slots).toEqual(['08:00', '12:00', '12:30', '13:00'])
    const gaps = dayGaps([...bride, { date: at(13, 30), status: 'SCHEDULED' }], 45)
    expect(gaps.map(g => [toTimeInput(g.start), g.minutes])).toEqual([['12:00', 90]])
  })
})

describe('freeSlots', () => {
  it('sugere só horários sem conflito', () => {
    const slots = freeSlots(day, [{ date: at(9), status: 'SCHEDULED' }], 45, { fromHour: 8, toHour: 10 }).map(toTimeInput)
    expect(slots).toEqual(['08:00', '10:00'])
  })
})

describe('dayGaps', () => {
  it('mostra o buraco onde cabe mais um atendimento', () => {
    const busy: Busy[] = [
      { date: at(7), status: 'COMPLETED' },
      { date: at(7, 45), status: 'SCHEDULED' },
      { date: at(9, 15), status: 'SCHEDULED' },
      { date: at(9, 45), status: 'CANCELLED' },
    ]
    const gaps = dayGaps(busy, 45)
    expect(gaps.map(g => [toTimeInput(g.start), g.minutes])).toEqual([['08:30', 45]])
  })
})

describe('carga do dia', () => {
  it('pontinhos e mapa de calor', () => {
    expect([0, 1, 3, 8].map(loadDots)).toEqual([0, 1, 2, 3])
    expect([0, 2, 5, 9, 17].map(heatLevel)).toEqual([0, 1, 2, 3, 4])
  })
})

describe('cleanDuration e formatDuration', () => {
  it('aceita de 5 min a 12 h, inteiros', () => {
    expect(cleanDuration(90)).toBe(90)
    expect(cleanDuration('45')).toBe(45)
    for (const v of [0, 4, 721, 1.5, 'abc', null, undefined, -30]) expect(cleanDuration(v)).toBeNull()
  })
  it('escreve como se fala', () => {
    expect(formatDuration(45)).toBe('45 min')
    expect(formatDuration(60)).toBe('1 h')
    expect(formatDuration(90)).toBe('1 h 30')
    expect(formatDuration(185)).toBe('3 h 05')
  })
})
