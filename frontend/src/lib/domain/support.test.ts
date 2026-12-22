import { describe, expect, it } from 'vitest'
import { addSpace, filterSpaces, readSupportChoice, SUPPORT_HOURS, supportSpaces } from './support'

const HOUR = 3_600_000

describe('lista de espaços do suporte', () => {
  const spaces = supportSpaces(
    [
      { id: 'b', data: { name: 'Studio Zélia', type: 'estetica' } },
      { id: 'a', data: { name: 'ateliê da Ana', type: 'maquiagem' } },
      { id: 'c', data: {} },
    ],
    [
      { id: 'b', data: { role: 'admin', tenantId: 'b', nome: 'Zélia Teste', email: 'zelia@exemplo.com' } },
      { id: 'a', data: { role: 'admin', tenantId: 'a', nome: 'Ana Teste', email: 'ana@exemplo.com', pagoAte: new Date(2027, 0, 10), precoMensal: 39.9, ultimoAcesso: new Date(2026, 11, 22, 14, 20) } },
      { id: 's', data: { role: 'suporte', tenantId: 'a', nome: 'Suporte', email: 'suporte@exemplo.com' } },
    ],
  )

  it('junta o espaço com a dona, em ordem alfabética', () => {
    expect(spaces.map(s => s.id)).toEqual(['c', 'a', 'b'])
    expect(spaces[1]).toEqual({ id: 'a', name: 'ateliê da Ana', type: 'maquiagem', ownerUid: 'a', ownerName: 'Ana Teste', ownerEmail: 'ana@exemplo.com', paidUntil: new Date(2027, 0, 10), monthlyPrice: 39.9, lastAccess: new Date(2026, 11, 22, 14, 20) })
    expect(spaces[2].paidUntil).toBeNull()
  })

  it('espaço sem nome ou sem dona continua na lista', () => {
    expect(spaces[0]).toEqual({ id: 'c', name: '', type: 'maquiagem', ownerUid: '', ownerName: '', ownerEmail: '', paidUntil: null, monthlyPrice: null, lastAccess: null })
  })

  it('espaço recém-aprovado entra em ordem alfabética', () => {
    const added = addSpace(spaces, { id: 'd', name: 'Beleza', type: 'estetica', ownerUid: 'd', ownerName: 'Bia', ownerEmail: 'bia@exemplo.com', paidUntil: null, monthlyPrice: null, lastAccess: null })
    expect(added.map(s => s.id)).toEqual(['c', 'a', 'd', 'b'])
  })

  it('busca por nome do espaço, da profissional ou e-mail, sem depender de acento', () => {
    expect(filterSpaces(spaces, 'atelie').map(s => s.id)).toEqual(['a'])
    expect(filterSpaces(spaces, 'ZELIA t').map(s => s.id)).toEqual(['b'])
    expect(filterSpaces(spaces, 'ana@').map(s => s.id)).toEqual(['a'])
    expect(filterSpaces(spaces, 'nada')).toEqual([])
    expect(filterSpaces(spaces, '  ')).toHaveLength(3)
  })
})

describe('espaço aberto nesta aba', () => {
  const saved = JSON.stringify({ uid: 'sup', tenantId: 'a', at: 1000 })

  it('vale para a mesma conta, até vencer em 8 horas', () => {
    expect(readSupportChoice(saved, 'sup', 1000 + SUPPORT_HOURS * HOUR - 1)).toEqual({ uid: 'sup', tenantId: 'a', at: 1000 })
    expect(readSupportChoice(saved, 'sup', 1000 + SUPPORT_HOURS * HOUR)).toBeNull()
    expect(readSupportChoice(saved, 'outra', 1000)).toBeNull()
  })

  it('ignora valor ausente ou corrompido', () => {
    for (const raw of [null, '', '{', 'null', '1', '{}', '{"uid":"sup"}', '{"uid":"sup","tenantId":1,"at":1}']) {
      expect(readSupportChoice(raw, 'sup', 1000)).toBeNull()
    }
  })
})
