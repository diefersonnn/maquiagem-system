import { describe, expect, it } from 'vitest'
import { browserAsksForStorage, shouldAskPersist } from './persistStorage'

const base = { supported: true, persisted: false, installed: false, asksUser: false }

describe('shouldAskPersist', () => {
  it('pede no Chrome e no Safari, que não perguntam nada', () => {
    expect(shouldAskPersist(base)).toBe(true)
  })
  it('não pede de novo se já foi concedido', () => {
    expect(shouldAskPersist({ ...base, persisted: true })).toBe(false)
  })
  it('não pede sem suporte', () => {
    expect(shouldAskPersist({ ...base, supported: false })).toBe(false)
  })
  it('no Firefox, só com o app instalado', () => {
    expect(shouldAskPersist({ ...base, asksUser: true })).toBe(false)
    expect(shouldAskPersist({ ...base, asksUser: true, installed: true })).toBe(true)
  })
})

describe('browserAsksForStorage', () => {
  it('reconhece o Firefox', () => {
    expect(browserAsksForStorage('Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0')).toBe(true)
  })
  it('Chrome e Safari não perguntam', () => {
    expect(browserAsksForStorage('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36')).toBe(false)
    expect(browserAsksForStorage('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')).toBe(false)
  })
})
