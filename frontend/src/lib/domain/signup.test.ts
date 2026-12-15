import { describe, expect, it } from 'vitest'
import { cleanSignup, readSignupDraft, SIGNUP_NAME_MAX, toSignupRequest } from './signup'

const valid = { nome: ' Bia  Teste ', whatsapp: '(00) 90000-0000', negocio: ' Studio  Novo ', type: 'estetica' as const }

describe('cleanSignup', () => {
  it('limpa os espaços e deixa só os números do WhatsApp', () => {
    expect(cleanSignup(valid)).toEqual({ nome: 'Bia Teste', whatsapp: '00900000000', negocio: 'Studio Novo', type: 'estetica' })
    expect(cleanSignup({ ...valid, whatsapp: '(00) 3000-0000' }).whatsapp).toBe('0030000000')
  })

  it('diz o que falta ou passa do limite', () => {
    expect(() => cleanSignup({ ...valid, nome: '  ' })).toThrow('seu nome')
    expect(() => cleanSignup({ ...valid, nome: 'a'.repeat(SIGNUP_NAME_MAX + 1) })).toThrow('80')
    expect(() => cleanSignup({ ...valid, negocio: ' ' })).toThrow('nome do negócio')
    expect(() => cleanSignup({ ...valid, negocio: 'a'.repeat(61) })).toThrow('60')
    expect(() => cleanSignup({ ...valid, type: null })).toThrow('tipo')
    for (const whatsapp of ['', '90000-0000', '123456789012']) expect(() => cleanSignup({ ...valid, whatsapp })).toThrow('DDD')
  })
})

describe('readSignupDraft', () => {
  it('lê o que foi guardado', () => {
    const data = cleanSignup(valid)
    expect(readSignupDraft(JSON.stringify(data))).toEqual(data)
  })

  it('ignora valor ausente, corrompido ou incompleto', () => {
    for (const raw of [null, '', '{', 'null', '1', '{}', JSON.stringify({ ...valid, type: 'outro' }), JSON.stringify({ ...valid, negocio: 5 })]) {
      expect(readSignupDraft(raw)).toBeNull()
    }
  })
})

describe('toSignupRequest', () => {
  it('lê o documento, e status desconhecido nunca vale como aprovado', () => {
    const data = { ...cleanSignup(valid), email: 'bia@exemplo.com', status: 'recusado' }
    expect(toSignupRequest('u1', data, null)).toEqual({ id: 'u1', ...data, createdAt: null })
    expect(toSignupRequest('u1', { ...data, status: 'outro' }, null).status).toBe('pendente')
    expect(toSignupRequest('u1', {}, null)).toMatchObject({ nome: '', type: 'maquiagem', status: 'pendente' })
  })
})
