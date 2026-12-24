import { describe, expect, it } from 'vitest'
import {
  appointmentMessage, facebookSearchLink, fillTemplate, healthConsentMessage, instagramDmLink,
  instagramProfileLink, whatsappLink, whatsappNumber, whenLabel,
} from './messages'
import { TENANT_TEXTS } from './tenantType'

const now = new Date(2026, 11, 12, 10)

describe('modelos de mensagem', () => {
  it('preenche os campos, com ou sem acento', () => {
    expect(fillTemplate('Oi, {nome}! {serviço} às {hora}. {outro}', { nome: 'Ana', servico: 'Penteado', hora: '09:00' }))
      .toBe('Oi, Ana! Penteado às 09:00. {outro}')
  })

  it('diz hoje, amanhã ou a data', () => {
    expect(whenLabel(new Date(2026, 11, 12, 18), now)).toBe('hoje')
    expect(whenLabel(new Date(2026, 11, 13, 9), now)).toBe('amanhã')
    expect(whenLabel(new Date(2026, 11, 19, 9), now)).toBe('no dia 19/12 (sábado)')
  })

  it('monta o lembrete padrão', () => {
    const text = appointmentMessage(TENANT_TEXTS.maquiagem.templates.reminder, {
      firstName: 'Priscila', serviceName: 'Penteado', date: new Date(2026, 11, 13, 9, 0), now,
    })
    expect(text).toBe('Oi, Priscila! Tudo bem? Passando para confirmar seu horário de Penteado amanhã, às 09:00. Posso confirmar?')
  })
})

describe('links', () => {
  it('monta o número do WhatsApp com 55', () => {
    expect(whatsappNumber('(11) 99999-1234')).toBe('5511999991234')
    expect(whatsappNumber('+55 11 99999-1234')).toBe('5511999991234')
    expect(whatsappNumber('(11) 3333-1234')).toBe('551133331234')
    expect(whatsappNumber('99999-1234')).toBeNull()
    expect(whatsappNumber('')).toBeNull()
  })

  it('leva a mensagem codificada no wa.me', () => {
    expect(whatsappLink('(11) 99999-1234', 'Oi, Ana & cia?')).toBe('https://wa.me/5511999991234?text=Oi%2C%20Ana%20%26%20cia%3F')
    expect(whatsappLink('123')).toBeNull()
  })

  it('abre Instagram e Facebook', () => {
    expect(instagramProfileLink('@ana.make')).toBe('https://instagram.com/ana.make')
    expect(instagramDmLink('@ana.make')).toBe('https://ig.me/m/ana.make')
    expect(facebookSearchLink('Bruna Ribeiro')).toBe('https://www.facebook.com/search/people/?q=Bruna%20Ribeiro')
    expect(instagramProfileLink('')).toBeNull()
  })
})

describe('healthConsentMessage', () => {
  it('pergunta pelo nome, diz o que vai anotar e que dá para apagar', () => {
    expect(healthConsentMessage(' Ana ', ' látex   e  esmalte ')).toBe(
      'Oi, Ana! Para cuidar bem de você no atendimento, posso anotar no meu cadastro que você tem alergia a látex e esmalte? ' +
      'Fica só comigo, e você pode pedir para apagar quando quiser.',
    )
  })
  it('sem nome nem alergia escrita, a pergunta continua certa', () => {
    expect(healthConsentMessage('', '')).toMatch(/^Oi! .* tem alergia\? Fica só comigo/)
  })
})
