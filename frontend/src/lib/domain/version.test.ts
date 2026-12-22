import { describe, expect, it } from 'vitest'
import { hasNewVersion, readPublished } from './version'

describe('hasNewVersion', () => {
  it('oferece quando a versão publicada é outra', () => {
    expect(hasNewVersion('abc1234', 'def5678')).toBe(true)
    expect(hasNewVersion('abc1234', ' def5678 ')).toBe(true)
  })
  it('não oferece na mesma versão', () => {
    expect(hasNewVersion('abc1234', 'abc1234')).toBe(false)
  })
  it('sem versão de um dos lados, não oferece nada', () => {
    expect(hasNewVersion('', 'def5678')).toBe(false)
    expect(hasNewVersion('abc1234', '')).toBe(false)
    expect(hasNewVersion('abc1234', null)).toBe(false)
    expect(hasNewVersion('abc1234', 42)).toBe(false)
  })
})

describe('readPublished', () => {
  it('lê a versão do arquivo', () => {
    expect(readPublished({ version: 'abc1234' })).toBe('abc1234')
  })
  it('arquivo estranho vira vazio', () => {
    for (const json of [null, 'abc', [], {}, { version: 3 }]) expect(readPublished(json)).toBe('')
  })
})
