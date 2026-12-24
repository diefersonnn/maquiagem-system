import { describe, expect, it } from 'vitest'
import { decodeVisits, encodeVisits, needsRecount, touchesVisits, VISITS_MAX_AGE_DAYS } from './visits'
import { visitStats } from './clients'

const toDate = (v: unknown) => (v instanceof Date ? v : null)

describe('contagem de visitas', () => {
  it('grava e lê de volta o mesmo que visitStats calcula', () => {
    const apts = [
      { clientId: 'a', date: new Date(2026, 0, 10), value: 100, status: 'COMPLETED' as const },
      { clientId: 'a', date: new Date(2026, 4, 2), value: 50.5, status: 'COMPLETED' as const },
      { clientId: 'b', date: new Date(2026, 3, 1), value: 80, status: 'CANCELLED' as const },
    ]
    const stats = visitStats(apts)
    const back = decodeVisits({ v: encodeVisits(stats), countedAt: new Date(2026, 5, 1) }, toDate)
    expect(back?.stats.get('a')).toEqual({ count: 2, total: 150.5, last: new Date(2026, 4, 2) })
    expect(back?.stats.has('b')).toBe(false)
    expect(back?.countedAt).toEqual(new Date(2026, 5, 1))
  })

  it('ignora linhas estragadas', () => {
    const back = decodeVisits({ v: { a: [0, 10, 5], b: 'x', c: [2, 'y', 1000], d: [1.5, 1, 1] } }, toDate)
    expect([...back!.stats.keys()]).toEqual(['c'])
    expect(back!.stats.get('c')!.total).toBe(0)
  })

  it('sem documento: null; refaz a contagem quando falta ou passou de um mês', () => {
    const now = new Date(2026, 11, 24)
    expect(decodeVisits(null, toDate)).toBeNull()
    expect(needsRecount(null, now)).toBe(true)
    expect(needsRecount({ stats: new Map(), countedAt: null }, now)).toBe(true)
    expect(needsRecount({ stats: new Map(), countedAt: new Date(2026, 11, 1) }, now)).toBe(false)
    expect(needsRecount({ stats: new Map(), countedAt: new Date(now.getTime() - (VISITS_MAX_AGE_DAYS + 1) * 86_400_000) }, now)).toBe(true)
    // Relógio do aparelho atrasado: melhor contar de novo
    expect(needsRecount({ stats: new Map(), countedAt: new Date(2027, 0, 5) }, now)).toBe(true)
  })

  it('só mexe na contagem quando o atendimento era ou ficou feito', () => {
    expect(touchesVisits({ status: 'SCHEDULED' }, { status: 'COMPLETED' })).toBe(true)
    expect(touchesVisits({ status: 'COMPLETED' }, { status: 'SCHEDULED' })).toBe(true)
    expect(touchesVisits({ status: 'COMPLETED' }, null)).toBe(true)
    expect(touchesVisits({ status: 'SCHEDULED' }, { status: 'CONFIRMED' })).toBe(false)
    expect(touchesVisits(null, { status: 'SCHEDULED' })).toBe(false)
  })
})
