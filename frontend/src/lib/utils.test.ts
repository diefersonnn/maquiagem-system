import { describe, expect, it } from 'vitest'
import { endTime, formatCurrency, heroNumberClass } from './utils'

describe('formatCurrency', () => {
  it('mostra centavos só quando existem', () => {
    expect(formatCurrency(43400)).toBe('R$ 43.400')
    expect(formatCurrency(740.3)).toBe('R$ 740,30')
    expect(formatCurrency(Number.NaN)).toBe('R$ 0')
  })
})

describe('heroNumberClass', () => {
  it('diminui o número grande do Caixa quando o valor é longo (cabe num celular de 360 px)', () => {
    expect(heroNumberClass(formatCurrency(43400))).toBe('text-[48px]')
    expect(heroNumberClass(formatCurrency(123456))).toBe('text-[48px]')
    expect(heroNumberClass(formatCurrency(10288.89))).toBe('text-[40px]')
    expect(heroNumberClass(formatCurrency(123466.68))).toBe('text-[34px]')
    expect(heroNumberClass(formatCurrency(1234567.89))).toBe('text-[34px]')
  })
})

describe('endTime', () => {
  it('soma a duração ao começo, e fica vazio sem duração', () => {
    const date = new Date(2026, 11, 24, 14, 0)
    expect(endTime({ date, duration: 90 })).toBe('15:30')
    expect(endTime({ date, duration: null })).toBe('')
  })
})
