import { describe, expect, it } from 'vitest'
import { acceptedMessage, acceptsBooking, cleanBooking, declinedMessage, splitName } from './booking'

const page = { services: [{ id: 's1', name: 'Noiva', price: 300 }, { id: 's2', name: 'Social', price: null }] }
const free = ['2026-12-26T10:00-03:00', '2026-12-26T14:00-03:00']
const form = { h: '2026-12-26T10:00-03:00', servico: 's1', nome: '  Maria   da Silva ', whatsapp: '(11) 98765-4321', obs: 'Primeira vez', site: '' }

describe('pedido pela Minha página', () => {
  it('aceita pedido só com a opção ligada, horários à vista e serviço', () => {
    expect(acceptsBooking({ booking: true, showTimes: true, services: page.services })).toBe(true)
    expect(acceptsBooking({ booking: true, showTimes: false, services: page.services })).toBe(false)
    expect(acceptsBooking({ booking: false, showTimes: true, services: page.services })).toBe(false)
    expect(acceptsBooking({ booking: true, showTimes: true, services: [] })).toBe(false)
  })

  it('limpa o formulário', () => {
    expect(cleanBooking(form, page, free)).toEqual({
      at: '2026-12-26T10:00-03:00', serviceId: 's1', serviceName: 'Noiva', price: 300, name: 'Maria da Silva', phone: '11987654321', note: 'Primeira vez',
    })
    expect(cleanBooking({ ...form, whatsapp: '+55 11 98765-4321' }, page, free).phone).toBe('11987654321')
  })

  it('recusa horário ocupado, serviço que não está na página, nome e WhatsApp ruins e robô', () => {
    expect(() => cleanBooking({ ...form, h: '2026-12-26T11:00-03:00' }, page, free)).toThrow('não está mais livre')
    expect(() => cleanBooking({ ...form, servico: 'outro' }, page, free)).toThrow('Escolha o serviço')
    expect(() => cleanBooking({ ...form, nome: 'M' }, page, free)).toThrow('seu nome')
    expect(() => cleanBooking({ ...form, whatsapp: '98765-4321' }, page, free)).toThrow('WhatsApp')
    expect(() => cleanBooking({ ...form, site: 'http://spam' }, page, free)).toThrow('Não foi possível')
  })

  it('mensagens e nome', () => {
    expect(acceptedMessage({ firstName: 'Maria', serviceName: 'Noiva', when: 'amanhã', time: '10:00' })).toContain('Está confirmado: Noiva amanhã, às 10:00')
    expect(declinedMessage({ firstName: 'Maria', when: 'amanhã', time: '10:00' })).toContain('não consigo atender')
    expect(splitName(' Maria da  Silva ')).toEqual({ firstName: 'Maria', lastName: 'da Silva' })
    expect(splitName('Maria')).toEqual({ firstName: 'Maria', lastName: '' })
  })
})
