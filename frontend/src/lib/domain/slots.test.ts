import { describe, expect, it } from 'vitest'
import { dayGaps, findConflict, freeSlots, heatLevel, loadDots, type Busy } from './slots'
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
