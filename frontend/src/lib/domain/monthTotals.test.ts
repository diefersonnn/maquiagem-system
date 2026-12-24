import { describe, expect, it } from 'vitest'
import { mergeMonthTotals, monthEdges, startedMonths } from './monthTotals'

describe('totais por mês', () => {
  it('marca o começo de cada mês e do ano seguinte', () => {
    const e = monthEdges(2026)
    expect(e).toHaveLength(13)
    expect(e[0]).toEqual(new Date(2026, 0, 1))
    expect(e[12]).toEqual(new Date(2027, 0, 1))
  })

  it('só pede os meses que já começaram', () => {
    expect(startedMonths(2026, new Date(2026, 2, 10))).toEqual([0, 1, 2])
    expect(startedMonths(2025, new Date(2026, 2, 10))).toHaveLength(12)
    expect(startedMonths(2027, new Date(2026, 2, 10))).toEqual([])
  })

  it('o mês aberto na tela vale o que foi calculado dos lançamentos', () => {
    const t = mergeMonthTotals(
      [{ month: 0, income: 100.004, expense: 20 }, { month: 1, income: 50, expense: 0 }],
      { month: 1, income: 75, expense: 5 },
    )
    expect(t?.income.slice(0, 3)).toEqual([100, 75, 0])
    expect(t?.expense.slice(0, 3)).toEqual([20, 5, 0])
  })

  it('soma estragada: null, para ler o ano todo', () => {
    expect(mergeMonthTotals([{ month: 0, income: Number.NaN, expense: 0 }], null)).toBeNull()
    expect(mergeMonthTotals([{ month: 0, income: 10, expense: null }], null)).toBeNull()
  })
})
