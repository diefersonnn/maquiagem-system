import { describe, expect, it } from 'vitest'
import { isValidMoney, moneyInput, parseMoney, safeMoney } from './money'

describe('parseMoney', () => {
  it('aceita os jeitos comuns de digitar', () => {
    expect(parseMoney('150')).toBe(150)
    expect(parseMoney('150,50')).toBe(150.5)
    expect(parseMoney('R$ 1.234,56')).toBe(1234.56)
    expect(parseMoney('150.50')).toBe(150.5)
    expect(parseMoney('1.234')).toBe(1234)
    expect(parseMoney(' 90 ')).toBe(90)
    expect(parseMoney(0)).toBe(0)
  })

  it('nunca devolve NaN: vazio, texto e negativo viram null', () => {
    expect(parseMoney('')).toBeNull()
    expect(parseMoney('abc')).toBeNull()
    expect(parseMoney('-5')).toBeNull()
    expect(parseMoney('1,2,3')).toBeNull()
    expect(parseMoney(Number.NaN)).toBeNull()
    expect(parseMoney(undefined)).toBeNull()
  })
})

describe('moneyInput e safeMoney', () => {
  it('preenche o campo sem casas desnecessárias', () => {
    expect(moneyInput(150)).toBe('150')
    expect(moneyInput(150.5)).toBe('150,50')
    expect(moneyInput(Number.NaN)).toBe('')
  })

  it('trata valores quebrados como zero nas somas', () => {
    expect(safeMoney(Number.NaN)).toBe(0)
    expect(safeMoney(undefined)).toBe(0)
    expect(safeMoney(-3)).toBe(0)
    expect(isValidMoney(10)).toBe(true)
    expect(isValidMoney(Number.POSITIVE_INFINITY)).toBe(false)
  })
})
