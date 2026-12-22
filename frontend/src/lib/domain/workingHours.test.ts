import { describe, expect, it } from 'vitest'
import { toTimeInput } from './dates'
import {
  blockLabel, blocksOnDay, DEFAULT_WORKING_HOURS, formatClock, hoursWarning, parseClock, parseWorkingHours,
  pageFreeTimes, planBlock, serializeWorkingHours, toZonedIso, warningText, workingHoursProblem, workingSlots, type Block, type WorkingHours,
} from './workingHours'

// 19/12/2026 é sábado; 20/12, domingo
const sat = new Date(2026, 11, 19)
const sun = new Date(2026, 11, 20)
const at = (h: number, m = 0, d = 19) => new Date(2026, 11, d, h, m)

const hours: WorkingHours = {
  days: [null, ...Array.from({ length: 6 }, () => ({ start: 8 * 60, end: 18 * 60 }))],
  lunch: { start: 12 * 60, end: 13 * 60 },
}

describe('relógio', () => {
  it('lê e escreve HH:MM', () => {
    expect(parseClock('08:30')).toBe(510)
    expect(parseClock('8:05')).toBe(485)
    expect(parseClock('24:00')).toBe(1440)
    expect(parseClock('24:30')).toBeNull()
    expect(parseClock('12:60')).toBeNull()
    expect(parseClock('meio-dia')).toBeNull()
    expect(formatClock(510)).toBe('08:30')
  })
})

describe('parseWorkingHours', () => {
  it('ida e volta pelo texto salvo', () => {
    expect(parseWorkingHours(serializeWorkingHours(hours))).toEqual(hours)
  })

  it('vazio ou estragado vale o padrão de sempre (6h às 21h, todo dia)', () => {
    expect(parseWorkingHours('')).toBe(DEFAULT_WORKING_HOURS)
    expect(parseWorkingHours('{oi')).toBe(DEFAULT_WORKING_HOURS)
    expect(parseWorkingHours('{"days":[]}')).toBe(DEFAULT_WORKING_HOURS)
  })

  it('dia com faixa inválida vira folga', () => {
    const raw = JSON.stringify({ days: [{ start: 600, end: 500 }, null, null, null, null, null, { start: 480, end: 720 }], lunch: 'x' })
    const parsed = parseWorkingHours(raw)
    expect(parsed.days[0]).toBeNull()
    expect(parsed.days[6]).toEqual({ start: 480, end: 720 })
    expect(parsed.lunch).toBeNull()
  })
})

describe('workingHoursProblem', () => {
  it('aceita um horário normal', () => expect(workingHoursProblem(hours)).toBeNull())
  it('recusa semana toda de folga', () => {
    expect(workingHoursProblem({ days: Array(7).fill(null), lunch: null })).toMatch(/pelo menos um dia/)
  })
  it('recusa fim antes do começo', () => {
    const bad = { ...hours, days: hours.days.map((d, i) => (i === 2 ? { start: 600, end: 540 } : d)) }
    expect(workingHoursProblem(bad)).toMatch(/^Terça/)
  })
})

describe('hoursWarning', () => {
  const block: Block = { id: 'b', start: at(15), end: at(17), reason: 'Consulta' }

  it('dentro do expediente não avisa', () => {
    expect(hoursWarning(at(9), 60, hours, [])).toBeNull()
    expect(hoursWarning(at(17), 60, hours, [])).toBeNull()
  })

  it('avisa folga, fora do horário, almoço e bloqueio', () => {
    expect(hoursWarning(at(10, 0, 20), 60, hours, [])).toEqual({ kind: 'folga' })
    expect(hoursWarning(at(7, 30), 60, hours, [])?.kind).toBe('fora')
    expect(hoursWarning(at(17, 30), 60, hours, [])?.kind).toBe('fora')
    expect(hoursWarning(at(11, 30), 60, hours, [])?.kind).toBe('almoco')
    expect(hoursWarning(at(14, 30), 60, hours, [block])).toEqual({ kind: 'bloqueio', block })
  })

  it('encostar no almoço ou no bloqueio pode', () => {
    expect(hoursWarning(at(11), 60, hours, [])).toBeNull()
    expect(hoursWarning(at(14), 60, hours, [block])).toBeNull()
  })

  it('textos', () => {
    expect(warningText({ kind: 'fora', range: { start: 480, end: 1080 } })).toBe('Fica fora do horário de trabalho (08:00 às 18:00).')
    expect(warningText({ kind: 'bloqueio', block })).toBe('Horário bloqueado: Consulta.')
  })
})

describe('workingSlots', () => {
  it('só sugere dentro do expediente, sem almoço e bloqueios', () => {
    const block: Block = { id: 'b', start: at(15), end: at(16), reason: null }
    const slots = workingSlots(sat, [{ date: at(9), status: 'SCHEDULED', duration: 60 }], 45, hours, [block], { duration: 60 }).map(toTimeInput)
    expect(slots[0]).toBe('08:00')
    expect(slots).not.toContain('08:30')
    expect(slots).toContain('10:00')
    expect(slots).not.toContain('11:30')
    expect(slots).not.toContain('12:00')
    expect(slots).toContain('13:00')
    expect(slots).not.toContain('14:30')
    expect(slots).toContain('16:00')
    expect(slots[slots.length - 1]).toBe('17:00')
  })

  it('folga não tem horário', () => {
    expect(workingSlots(sun, [], 45, hours, [])).toEqual([])
  })
})

describe('bloqueios', () => {
  it('planBlock: dia todo ou faixa', () => {
    expect(planBlock(sat, true, '', '')).toEqual({ start: at(0), end: at(0, 0, 20) })
    expect(planBlock(sat, false, '12:00', '14:00')).toEqual({ start: at(12), end: at(14) })
    expect(planBlock(sat, false, '14:00', '12:00')).toBe('O fim precisa ser depois do começo.')
    expect(planBlock(sat, false, '', '12:00')).toBe('Escolha o começo e o fim.')
  })

  it('blocksOnDay e blockLabel', () => {
    const allDay: Block = { id: 'a', start: at(0), end: at(0, 0, 20), reason: null }
    const lunch: Block = { id: 'l', start: at(12), end: at(14), reason: null }
    expect(blocksOnDay([lunch, allDay], sat).map(b => b.id)).toEqual(['a', 'l'])
    expect(blocksOnDay([lunch, allDay], sun)).toEqual([])
    expect(blockLabel(allDay, sat)).toBe('Dia todo')
    expect(blockLabel(lunch, sat)).toBe('12:00 às 14:00')
  })
})

describe('horários para a página pública', () => {
  it('dia e hora com o fuso', () => {
    expect(toZonedIso(at(14))).toBe('2026-12-19T14:00-03:00')
  })

  it('de hora em hora, no expediente, sem o que está ocupado e a partir de 2 h depois de agora', () => {
    const now = at(9, 30) // sábado
    const busy = [{ date: at(15), status: 'SCHEDULED' as const, duration: 60 }]
    const times = pageFreeTimes(now, 2, busy, 45, hours, [])
    expect(times.filter(t => t.startsWith('2026-12-19')).map(t => t.slice(11, 16))).toEqual(['13:00', '14:00', '16:00', '17:00'])
    // Domingo é folga
    expect(times.some(t => t.startsWith('2026-12-20'))).toBe(false)
  })
})
