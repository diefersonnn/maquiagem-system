import { describe, expect, it } from 'vitest'
import { cleanCode, groupKey, secondFactorError } from './secondFactor'

describe('segundo fator', () => {
  it('aceita só 6 números, com ou sem espaço', () => {
    expect(cleanCode('123456')).toBe('123456')
    expect(cleanCode(' 123 456 ')).toBe('123456')
    for (const wrong of ['', '12345', '1234567', '12a456', '12-456']) expect(cleanCode(wrong)).toBeNull()
  })

  it('mostra a chave em grupos de 4', () => {
    expect(groupKey('ABCDEFGHIJKLMNOPQRS')).toBe('ABCD EFGH IJKL MNOP QRS')
    expect(groupKey('')).toBe('')
  })

  it('traduz os erros do Firebase e deixa os outros para quem chamou', () => {
    expect(secondFactorError('auth/invalid-verification-code')).toMatch(/errado ou vencido/)
    expect(secondFactorError('auth/unverified-email')).toMatch(/Confirme o e-mail/)
    expect(secondFactorError('auth/network-request-failed')).toBeNull()
    expect(secondFactorError(undefined)).toBeNull()
  })
})
