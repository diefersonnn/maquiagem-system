import { describe, expect, it } from 'vitest'
import { lastAccessLabel, shouldRecordAccess } from './lastAccess'

const now = new Date(2026, 11, 22, 15, 0)

describe('shouldRecordAccess', () => {
  it('grava quando ainda não há registro', () => {
    expect(shouldRecordAccess(null, now)).toBe(true)
  })

  it('não grava de novo antes de 1 hora', () => {
    expect(shouldRecordAccess(new Date(2026, 11, 22, 14, 1), now)).toBe(false)
  })

  it('grava depois de 1 hora', () => {
    expect(shouldRecordAccess(new Date(2026, 11, 22, 14, 0), now)).toBe(true)
  })

  it('grava se o relógio do aparelho estiver muito atrasado', () => {
    expect(shouldRecordAccess(new Date(2026, 11, 22, 18, 0), now)).toBe(true)
  })
})

describe('lastAccessLabel', () => {
  it('sem registro', () => {
    expect(lastAccessLabel(null, now)).toBe('Sem registro de acesso')
  })

  it('hoje e ontem, com a hora', () => {
    expect(lastAccessLabel(new Date(2026, 11, 22, 9, 5), now)).toBe('Último acesso hoje, 09:05')
    expect(lastAccessLabel(new Date(2026, 11, 21, 23, 40), now)).toBe('Último acesso ontem, 23:40')
  })

  it('conta os dias do calendário, não as horas', () => {
    expect(lastAccessLabel(new Date(2026, 11, 20, 23, 0), now)).toBe('Último acesso há 2 dias')
    expect(lastAccessLabel(new Date(2026, 10, 23, 10, 0), now)).toBe('Último acesso há 29 dias')
  })

  it('mais antigo, mostra a data', () => {
    expect(lastAccessLabel(new Date(2026, 10, 22, 10, 0), now)).toBe('Último acesso em 22/11/2026')
  })

  it('hora do servidor um pouco à frente do aparelho conta como hoje', () => {
    expect(lastAccessLabel(new Date(2026, 11, 22, 15, 3), now)).toBe('Último acesso hoje, 15:03')
  })
})
