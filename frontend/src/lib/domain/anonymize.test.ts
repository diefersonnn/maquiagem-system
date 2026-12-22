import { describe, expect, it } from 'vitest'
import { anonymizedClientFields, MAX_ANONYMIZE_WRITES, planAnonymize, REMOVED_NAME, withoutName } from './anonymize'

describe('anonymizedClientFields', () => {
  it('não sobra nada que identifique a pessoa', () => {
    const fields = anonymizedClientFields()
    expect(`${fields.firstName} ${fields.lastName}`).toBe(REMOVED_NAME)
    for (const key of ['phone', 'instagram', 'facebook', 'birthday', 'skinType', 'allergies', 'preferences', 'notes'] as const) {
      expect(fields[key]).toBe('')
    }
    expect(fields.healthConsentAt).toBeNull()
  })
})

describe('withoutName', () => {
  it('troca o nome completo e o primeiro nome, sem diferenciar maiúsculas', () => {
    expect(withoutName('Maquiagem social - Ana Souza', ['Ana Souza', 'Ana'])).toBe(`Maquiagem social - ${REMOVED_NAME}`)
    expect(withoutName('Sinal da ANA SOUZA', ['Ana Souza'])).toBe(`Sinal da ${REMOVED_NAME}`)
  })
  it('o texto trocado não é trocado de novo', () => {
    expect(withoutName('Noiva - Cliente Antiga', ['Cliente Antiga', 'Cliente'])).toBe(`Noiva - ${REMOVED_NAME}`)
  })
  it('só troca a palavra inteira', () => {
    expect(withoutName('Banana - Ana', ['Ana'])).toBe(`Banana - ${REMOVED_NAME}`)
    expect(withoutName('Ângela e Ângelo', ['Ângela'])).toBe(`${REMOVED_NAME} e Ângelo`)
  })
  it('caracteres especiais no nome não quebram a busca', () => {
    expect(withoutName('Noiva - Ana (Bia)', ['Ana (Bia)'])).toBe(`Noiva - ${REMOVED_NAME}`)
  })
  it('nome vazio ou de uma letra não apaga o texto', () => {
    expect(withoutName('Compra: Base', ['', 'a'])).toBe('Compra: Base')
  })
})

describe('planAnonymize', () => {
  it('troca o nome nos atendimentos, apaga as observações e só muda os lançamentos com o nome', () => {
    const plan = planAnonymize(['Ana Souza'], [{ id: 'a1' }], [
      { id: 'f1', description: 'Noiva - Ana Souza' },
      { id: 'f2', description: 'Atendimento' },
    ])
    expect(plan.appointments).toEqual([{ id: 'a1', fields: { clientName: REMOVED_NAME, notes: null } }])
    expect(plan.financials).toEqual([{ id: 'f1', fields: { description: `Noiva - ${REMOVED_NAME}` } }])
  })
  it('recusa quando não cabe numa gravação só', () => {
    const many = Array.from({ length: MAX_ANONYMIZE_WRITES }, (_, i) => ({ id: `a${i}` }))
    expect(() => planAnonymize(['Ana'], many, [])).toThrow(/histórico demais/)
  })
})
