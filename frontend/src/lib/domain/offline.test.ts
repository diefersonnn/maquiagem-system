import { describe, expect, it } from 'vitest'
import { offlineText } from './offline'

describe('offlineText', () => {
  it('com internet, sem faixa', () => {
    expect(offlineText(true, 0)).toBeNull()
    expect(offlineText(true, 3)).toBeNull()
  })
  it('sem internet e nada esperando', () => {
    expect(offlineText(false, 0)).toBe('Sem internet. Pode continuar: o que você salvar fica no aparelho.')
  })
  it('conta as alterações esperando', () => {
    expect(offlineText(false, 1)).toBe('Sem internet · 1 alteração esperando para ir à nuvem')
    expect(offlineText(false, 4)).toBe('Sem internet · 4 alterações esperando para ir à nuvem')
  })
})
