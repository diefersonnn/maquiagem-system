import { describe, expect, it } from 'vitest'
import { crc16, depositMessage, normalizePixKey, parsePixSettings, pixPayload, pixText, suggestedDeposit } from './pix'

describe('Pix copia e cola', () => {
  it('confere o CRC com o exemplo do manual do Banco Central', () => {
    const body = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304'
    expect(crc16(body)).toBe('1D3D')
  })

  it('monta o código com chave, valor, nome e cidade', () => {
    const code = pixPayload({ key: '+5511999991234', name: 'Ana Cláudia Make', city: 'São Paulo', amount: 50 })
    expect(code).toBe(
      '00020126360014br.gov.bcb.pix0114+5511999991234520400005303986540550.005802BR5916ANA CLAUDIA MAKE6009SAO PAULO62070503***6304'
      + crc16('00020126360014br.gov.bcb.pix0114+5511999991234520400005303986540550.005802BR5916ANA CLAUDIA MAKE6009SAO PAULO62070503***6304'),
    )
  })

  it('sem valor, deixa quem paga digitar; identificador vira só letras e números', () => {
    const code = pixPayload({ key: 'ana@exemplo.com', name: 'Ana', city: 'Recife', txid: 'sinal-24/12' })
    expect(code).not.toContain('5405')
    expect(code).toContain('0509sinal2412')
  })

  it('reconhece cada tipo de chave', () => {
    expect(normalizePixKey('(11) 99999-1234')).toEqual({ key: '+5511999991234', kind: 'telefone' })
    expect(normalizePixKey('+55 11 99999-1234')).toEqual({ key: '+5511999991234', kind: 'telefone' })
    expect(normalizePixKey('249.715.637-92')).toEqual({ key: '24971563792', kind: 'cpf' })
    expect(normalizePixKey('12.345.678/0001-95')).toEqual({ key: '12345678000195', kind: 'cnpj' })
    expect(normalizePixKey(' Ana@Exemplo.com ')).toEqual({ key: 'ana@exemplo.com', kind: 'email' })
    expect(normalizePixKey('123E4567-E12B-12D1-A456-426655440000')).toEqual({ key: '123e4567-e12b-12d1-a456-426655440000', kind: 'aleatoria' })
    expect(normalizePixKey('123')).toBeNull()
    expect(normalizePixKey('ana@')).toBeNull()
  })

  it('nome e cidade sem acento, em maiúsculas e no tamanho do padrão', () => {
    expect(pixText('Estúdio da Maria Conceição Ltda', 25)).toBe('ESTUDIO DA MARIA CONCEICA')
    expect(pixText('Florianópolis', 15)).toBe('FLORIANOPOLIS')
  })

  it('sugere 30% de sinal em reais inteiros', () => {
    expect(suggestedDeposit(180)).toBe(54)
    expect(suggestedDeposit(95)).toBe(29)
    expect(suggestedDeposit(0)).toBe(0)
  })
})

describe('Ajustes do Pix', () => {
  it('lê o que foi gravado e recusa o que não serve', () => {
    expect(parsePixSettings(JSON.stringify({ key: '(11) 99999-1234', name: 'Ana', city: 'Recife' })))
      .toEqual({ key: '+5511999991234', kind: 'telefone', name: 'Ana', city: 'Recife' })
    expect(parsePixSettings(undefined)).toBeNull()
    expect(parsePixSettings('{quebrado')).toBeNull()
    expect(parsePixSettings(JSON.stringify({ key: '123', name: 'Ana', city: 'Recife' }))).toBeNull()
    expect(parsePixSettings(JSON.stringify({ key: 'ana@exemplo.com', name: '', city: 'Recife' }))).toBeNull()
  })

  it('a mensagem termina com o código sozinho', () => {
    const text = depositMessage({ firstName: 'Ana', serviceName: 'Noiva', when: 'amanhã', time: '09:00', amount: 'R$ 50,00', code: '000201XYZ' })
    expect(text.endsWith('\n\n000201XYZ')).toBe(true)
    expect(text).toContain('o sinal é de R$ 50,00')
  })
})
