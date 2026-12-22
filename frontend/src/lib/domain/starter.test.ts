import { describe, expect, it } from 'vitest'
import { needsStarterPayments, STARTER_PAYMENT_METHODS } from './starter'

describe('needsStarterPayments', () => {
  it('espaço vazio recebe as formas prontas', () => {
    expect(needsStarterPayments({ clients: 0, services: 0, paymentMethods: 0 })).toBe(true)
  })

  it('espaço em uso não recebe nada, mesmo sem nenhuma forma', () => {
    expect(needsStarterPayments({ clients: 3, services: 0, paymentMethods: 0 })).toBe(false)
    expect(needsStarterPayments({ clients: 0, services: 1, paymentMethods: 0 })).toBe(false)
    expect(needsStarterPayments({ clients: 0, services: 0, paymentMethods: 1 })).toBe(false)
  })

  it('formas com ids fixos e nomes diferentes', () => {
    expect(new Set(STARTER_PAYMENT_METHODS.map(p => p.id)).size).toBe(STARTER_PAYMENT_METHODS.length)
    expect(STARTER_PAYMENT_METHODS.map(p => p.name)).toContain('Pix')
  })
})
