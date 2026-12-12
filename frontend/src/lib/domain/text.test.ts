import { describe, expect, it } from 'vitest'
import { capitalize, initials, normalizeText, plural } from './text'
import { csvCell, moneyCsv, toCsv } from './csv'
import { initialStatus, isActive, isOpen } from './status'

describe('textos', () => {
  it('acerta o plural', () => {
    expect(plural(1, 'atendimento', 'atendimentos')).toBe('1 atendimento')
    expect(plural(0, 'atendimento', 'atendimentos')).toBe('0 atendimentos')
    expect(plural(2, 'produto', 'produtos')).toBe('2 produtos')
    expect(plural(1234, 'cliente', 'clientes')).toBe('1.234 clientes')
  })

  it('maiúscula só na primeira letra', () => {
    expect(capitalize('sábado, 12 de dezembro')).toBe('Sábado, 12 de dezembro')
  })

  it('busca sem acento e iniciais', () => {
    expect(normalizeText('  Débora Conceição ')).toBe('debora conceicao')
    expect(initials('Ana Paula Souza')).toBe('AS')
    expect(initials('helena')).toBe('H')
  })
})

describe('status', () => {
  const now = new Date(2026, 11, 12, 10)

  it('cadastro de algo que já passou nasce Feito', () => {
    expect(initialStatus(new Date(2026, 11, 12, 9), now)).toBe('COMPLETED')
    expect(initialStatus(new Date(2026, 11, 12, 11), now)).toBe('SCHEDULED')
  })

  it('separa sem desfecho e ativos', () => {
    expect(isOpen('CONFIRMED')).toBe(true)
    expect(isOpen('COMPLETED')).toBe(false)
    expect(isActive('NO_SHOW')).toBe(false)
    expect(isActive('COMPLETED')).toBe(true)
  })
})

describe('csv', () => {
  it('escapa separador, aspas e quebra de linha', () => {
    expect(csvCell('Pix; Cartão')).toBe('"Pix; Cartão"')
    expect(csvCell('Make "festa"')).toBe('"Make ""festa"""')
    expect(csvCell('linha\nnova')).toBe('"linha\nnova"')
    expect(csvCell(null)).toBe('')
  })

  it('não deixa texto virar fórmula', () => {
    expect(csvCell('=SOMA(A1)')).toBe("'=SOMA(A1)")
  })

  it('usa vírgula decimal e quebra de linha do Windows', () => {
    expect(moneyCsv(1234.5)).toBe('1234,50')
    expect(toCsv([['Data', 'Valor'], ['12/12/2026', moneyCsv(150)]])).toBe('Data;Valor\r\n12/12/2026;150,00')
  })
})
