import { describe, expect, it } from 'vitest'
import { TERMS_VERSION, termsDate, termsOutdated } from './terms'

describe('termos', () => {
  it('mostra a faixa só para quem leu uma versão anterior ou nenhuma', () => {
    expect(termsOutdated(TERMS_VERSION)).toBe(false)
    expect(termsOutdated('2099-01-01')).toBe(false)
    expect(termsOutdated('2026-01-01')).toBe(true)
    expect(termsOutdated(null)).toBe(true)
    expect(termsOutdated('')).toBe(true)
  })
  it('escreve a data da versão', () => {
    expect(termsDate('2026-12-23')).toBe('23/12/2026')
  })
})
