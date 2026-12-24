import { describe, expect, it } from 'vitest'
import { allDone, firstSteps, showFirstSteps } from './firstSteps'

const vazio = { services: 0, clients: 0, hasWorkingHours: false, installed: false }

describe('firstSteps', () => {
  it('conta nova: nada feito, serviços primeiro', () => {
    const steps = firstSteps(vazio)
    expect(steps.map(s => s.id)).toEqual(['servicos', 'horario', 'clientes', 'instalar'])
    expect(steps.every(s => !s.complete)).toBe(true)
    expect(allDone(steps)).toBe(false)
  })
  it('marca pelos dados', () => {
    const steps = firstSteps({ ...vazio, services: 2, clients: 1 })
    expect(steps.filter(s => s.complete).map(s => s.id)).toEqual(['servicos', 'clientes'])
  })
  it('só falta instalar: o cartão some', () => {
    expect(allDone(firstSteps({ services: 1, clients: 3, hasWorkingHours: true, installed: false }))).toBe(true)
  })
  it('tudo feito', () => {
    expect(allDone(firstSteps({ services: 1, clients: 3, hasWorkingHours: true, installed: true }))).toBe(true)
  })
})

describe('showFirstSteps', () => {
  it('conta nova mostra', () => {
    expect(showFirstSteps(vazio)).toBe(true)
  })
  it('quem já usa há tempo (10 clientes ou mais) não vê, mesmo sem horário de trabalho', () => {
    expect(showFirstSteps({ ...vazio, services: 3, clients: 10 })).toBe(false)
    expect(showFirstSteps({ ...vazio, services: 3, clients: 9 })).toBe(true)
  })
})
