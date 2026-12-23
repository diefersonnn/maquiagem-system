import { describe, expect, it } from 'vitest'
import type { AppointmentStatus } from '@/types'
import { freeRanges, placeDay, placeLanes, weekGrid } from './weekGrid'
import type { Block, WorkingHours } from './workingHours'

const day = (d: number, h = 0, m = 0) => new Date(2026, 11, d, h, m)
const week = Array.from({ length: 7 }, (_, i) => day(20 + i, 12))
const hours: WorkingHours = {
  days: [null, ...Array.from({ length: 6 }, () => ({ start: 8 * 60, end: 18 * 60 }))],
  lunch: null,
}
const apt = (id: string, date: Date, duration: number | null = null, status: AppointmentStatus = 'SCHEDULED') => ({ id, date, duration, status })
const block = (id: string, start: Date, end: Date): Block => ({ id, start, end, reason: null })
const at = (h: number, m = 0) => h * 60 + m

describe('placeLanes', () => {
  it('quem só encosta usa a largura toda', () => {
    const r = placeLanes([{ start: 60, end: 120 }, { start: 120, end: 180 }])
    expect(r.map(i => [i.lane, i.lanes])).toEqual([[0, 1], [0, 1]])
  })

  it('ao mesmo tempo ficam lado a lado, e a coluna que esvazia é usada de novo', () => {
    const r = placeLanes([{ start: 60, end: 240 }, { start: 60, end: 120 }, { start: 120, end: 180 }, { start: 240, end: 300 }])
    expect(r.map(i => [i.start, i.lane, i.lanes])).toEqual([[60, 0, 2], [60, 1, 2], [120, 1, 2], [240, 0, 1]])
  })

  it('três no mesmo horário dividem em três', () => {
    expect(placeLanes([{ start: 0, end: 60 }, { start: 10, end: 60 }, { start: 20, end: 60 }]).map(i => i.lanes)).toEqual([3, 3, 3])
  })
})

describe('placeDay', () => {
  const place = (taking: [number, number][], strips: [number, number][]) => {
    const range = ([start, end]: [number, number]) => ({ start, end })
    return placeDay(taking.map(range), strips.map(range)).map(i => [i.start, i.left, i.width])
  }

  it('a tira de cancelado sozinha deixa livre o lado direito', () => {
    expect(place([], [[60, 84]])).toEqual([[60, 0, 72]])
  })

  it('junto de quem ocupa o horário, a tira vai para a beirada e o outro não é cortado ao meio', () => {
    expect(place([[60, 120], [180, 240]], [[60, 84]])).toEqual([[60, 0, 78], [60, 78, 22], [180, 0, 100]])
  })

  it('dois ao mesmo tempo dividem o dia', () => {
    expect(place([[60, 120], [90, 150]], [])).toEqual([[60, 0, 50], [90, 50, 50]])
  })
})

describe('freeRanges', () => {
  it('de meia em meia hora, e o primeiro depois de um atendimento começa quando ele termina', () => {
    expect(freeRanges({ start: at(9), end: at(11) }, [{ start: at(9), end: at(9, 45) }]))
      .toEqual([{ start: at(9, 45), end: at(10, 30) }, { start: at(10, 30), end: at(11) }])
  })

  it('um vão pequeno demais para clicar não vira horário', () => {
    expect(freeRanges({ start: at(9), end: at(10) }, [{ start: at(9), end: at(9, 45) }])).toEqual([])
  })

  it('atendimentos ao mesmo tempo contam uma vez só', () => {
    expect(freeRanges({ start: at(9), end: at(12) }, [{ start: at(9), end: at(11, 30) }, { start: at(9, 30), end: at(10) }]))
      .toEqual([{ start: at(11, 30), end: at(12) }])
  })
})

describe('weekGrid', () => {
  it('mostra o expediente, e estica em horas cheias para quem está fora dele', () => {
    expect(weekGrid(week, [], [], hours, 45).range).toEqual({ start: at(8), end: at(18) })
    expect(weekGrid(week, [apt('a', day(22, 19, 30))], [], hours, 45).range).toEqual({ start: at(8), end: at(21) })
  })

  it('a altura é a duração ou, sem ela, o intervalo de Ajustes, com um mínimo para clicar', () => {
    const g = weekGrid(week, [apt('noiva', day(22, 9), 180), apt('antigo', day(22, 13)), apt('curto', day(22, 15), 5)], [], hours, 45)
    expect(g.days[2].items.map(i => i.end - i.start)).toEqual([180, 45, 24])
  })

  it('cancelado e falta viram uma tira e deixam o horário livre', () => {
    const g = weekGrid(week, [apt('a', day(23, 10), 120, 'CANCELLED')], [], hours, 45)
    expect(g.days[3].items[0]).toMatchObject({ start: at(10), end: at(10, 24) })
    expect(g.days[3].free).toContainEqual({ start: at(10), end: at(10, 30) })
  })

  it('atendimento perto da meia-noite acaba no fim do dia', () => {
    const g = weekGrid(week, [apt('a', day(26, 23, 50), 60)], [], hours, 45)
    expect(g.days[6].items[0]).toMatchObject({ start: at(23, 36), end: at(24) })
    expect(g.range.end).toBe(at(24))
  })

  it('bloqueio do dia todo fica no topo; o de parte do dia ocupa o horário sem esticar a grade à toa', () => {
    const g = weekGrid(week, [], [block('folga', day(24), day(25)), block('noite', day(23, 17), day(24)), block('cedo', day(22, 5), day(22, 6))], hours, 45)
    expect(g.days[4].allDay.map(b => b.id)).toEqual(['folga'])
    expect(g.days[4].items).toEqual([])
    expect(g.days[3].items[0]).toMatchObject({ start: at(17), end: at(18) })
    expect(g.days[3].free.at(-1)).toEqual({ start: at(16, 30), end: at(17) })
    expect(g.range).toEqual({ start: at(5), end: at(18) })
  })

  it('cada atendimento cai só no seu dia, e domingo de folga vem sem expediente', () => {
    const g = weekGrid(week, [apt('a', day(20, 23)), apt('b', day(21, 0, 10))], [], hours, 45)
    expect(g.days.map(d => d.items.map(i => i.key))).toEqual([['a'], ['b'], [], [], [], [], []])
    expect(g.days[0].hours).toBeNull()
  })
})
