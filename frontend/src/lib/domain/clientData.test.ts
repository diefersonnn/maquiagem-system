import { describe, expect, it } from 'vitest'
import type { Client } from '@/types'
import { clientDataFileName, clientDataText } from './clientData'

const client: Client = {
  id: 'c1', firstName: 'Ana', lastName: 'Souza', phone: '(00) 90000-0001', contactType: 'whatsapp',
  instagram: '@ana', birthday: '03-15', allergies: 'Látex', healthConsentAt: new Date(2026, 0, 5),
  createdAt: new Date(2025, 10, 1), updatedAt: null,
}
const now = new Date(2026, 11, 22, 10, 30)

describe('clientDataText', () => {
  it('traz cadastro, ficha com a autorização e os atendimentos, do mais recente ao mais antigo', () => {
    const text = clientDataText(client, [
      { date: new Date(2026, 5, 1, 9), serviceLabel: 'Social', status: 'COMPLETED', value: 180, deposit: 0, paymentLabel: 'Pix', notes: null },
      { date: new Date(2026, 10, 3, 14), serviceLabel: 'Noiva', status: 'NO_SHOW', value: 650.5, deposit: 100, paymentLabel: null, notes: 'Chega cedo' },
    ], 'Estúdio Exemplo', now)
    expect(text).toContain('Dados de Ana Souza guardados por Estúdio Exemplo')
    expect(text).toContain('WhatsApp: (00) 90000-0001')
    expect(text).toContain('Instagram: @ana')
    expect(text).toContain('Alergias: Látex')
    expect(text).toContain('Autorização para anotar alergias: 05/01/2026')
    expect(text).toContain('ATENDIMENTOS (2)')
    expect(text.indexOf('03/11/2026')).toBeLessThan(text.indexOf('01/06/2026'))
    expect(text).toMatch(/Noiva · Faltou · R\$\s650,50 · sinal de R\$\s100,00\n {2}Observação: Chega cedo/)
  })
  it('sem ficha nem atendimentos, diz que não há', () => {
    const text = clientDataText({ ...client, allergies: '', birthday: '', healthConsentAt: null }, [], '', now)
    expect(text).toContain('Nada anotado.')
    expect(text).toContain('Nenhum.')
  })
})

describe('clientDataFileName', () => {
  it('sem acento nem espaço', () => {
    expect(clientDataFileName({ ...client, firstName: 'Ângela', lastName: 'da Conceição' }, now)).toBe('dados-angela-da-conceicao-2026-12-22.txt')
  })
})
