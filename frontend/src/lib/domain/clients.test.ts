import { describe, expect, it } from 'vitest'
import type { Client } from '@/types'
import {
  birthdaysInMonth, formatBirthday, isBirthdayToday, matchesClient, parseBirthday,
  searchClients, shortName, toBirthday, visitStats, winBackList,
  healthConsent,
} from './clients'

function client(over: Partial<Client> & { id: string }): Client {
  return { firstName: '', lastName: '', phone: '', createdAt: null, updatedAt: null, ...over }
}

const debora = client({ id: '1', firstName: 'Débora', lastName: 'Lima', phone: '(11) 98888-1234' })
const anaPaula = client({ id: '2', firstName: 'Ana Paula', lastName: 'Silva', contactType: 'instagram', instagram: '@ana.make' })
const bruna = client({ id: '3', firstName: 'Bruna', lastName: 'Ribeiro', contactType: 'facebook', facebook: 'Bruna Ribeiro Makeup' })

describe('busca', () => {
  it('ignora acentos e ordem das palavras', () => {
    expect(matchesClient(debora, 'debora')).toBe(true)
    expect(matchesClient(anaPaula, 'ana silva')).toBe(true)
    expect(matchesClient(anaPaula, 'silva ana')).toBe(true)
  })

  it('acha por telefone, @ e Facebook', () => {
    expect(matchesClient(debora, '98888')).toBe(true)
    expect(matchesClient(anaPaula, '@ana.m')).toBe(true)
    expect(matchesClient(anaPaula, 'ana.make')).toBe(true)
    expect(matchesClient(bruna, 'makeup')).toBe(true)
    expect(matchesClient(bruna, 'carla')).toBe(false)
  })

  it('quem começa com o termo vem primeiro', () => {
    const list = [anaPaula, bruna, client({ id: '4', firstName: 'Mariana', lastName: 'Bru' })]
    expect(searchClients(list, 'bru').map(c => c.id)).toEqual(['3', '4'])
  })
})

describe('shortName', () => {
  it('nome e inicial do sobrenome, sem contar "de" e "da"', () => {
    expect(shortName({ firstName: 'Ana Beatriz', lastName: 'Albuquerque Exemplo' })).toBe('Ana Beatriz A.')
    expect(shortName({ firstName: 'Bia', lastName: 'da silva' })).toBe('Bia S.')
    expect(shortName({ firstName: 'Paula', lastName: '' })).toBe('Paula')
    expect(shortName({ firstName: 'Paula' })).toBe('Paula')
  })
})

describe('visitas e chamar de volta', () => {
  const now = new Date(2026, 11, 12)
  const apts = [
    { clientId: '1', date: new Date(2026, 9, 9), value: 150, status: 'COMPLETED' as const },
    { clientId: '1', date: new Date(2026, 8, 14), value: 180, status: 'COMPLETED' as const },
    { clientId: '1', date: new Date(2026, 10, 1), value: 150, status: 'NO_SHOW' as const },
    { clientId: '2', date: new Date(2026, 10, 28), value: 90, status: 'COMPLETED' as const },
  ]
  const stats = visitStats(apts)

  it('conta só os atendimentos feitos', () => {
    expect(stats.get('1')).toEqual({ count: 2, total: 330, last: new Date(2026, 9, 9) })
  })

  it('lista quem não vem há 60 dias ou mais', () => {
    const list = winBackList([debora, anaPaula, bruna], stats, now)
    expect(list.map(x => [x.client.id, x.days])).toEqual([['1', 64]])
  })

  it('não lista quem já tem horário marcado', () => {
    expect(winBackList([debora], stats, now, { exclude: new Set(['1']) })).toEqual([])
  })
})

describe('aniversário', () => {
  it('guarda dia e mês sem ano', () => {
    expect(toBirthday(3, 1)).toBe('01-03')
    expect(formatBirthday('01-03')).toBe('03/01')
    expect(parseBirthday('02-29')).toEqual({ month: 2, day: 29 })
    expect(parseBirthday('02-30')).toBeNull()
    expect(parseBirthday('13-01')).toBeNull()
  })

  it('lista aniversariantes do mês em ordem de dia', () => {
    const list = [client({ id: 'a', firstName: 'Zoe', birthday: '12-20' }), client({ id: 'b', firstName: 'Lia', birthday: '12-05' }), client({ id: 'c', firstName: 'Eva', birthday: '01-05' })]
    expect(birthdaysInMonth(list, 12).map(x => [x.client.id, x.day])).toEqual([['b', 5], ['a', 20]])
    expect(isBirthdayToday('12-12', new Date(2026, 11, 12))).toBe(true)
  })
})

describe('healthConsent', () => {
  const before = new Date(2026, 0, 10)
  it('sem alergia, não guarda autorização', () => {
    expect(healthConsent('', true, before)).toBe('clear')
    expect(healthConsent('   ', false, null)).toBe('clear')
  })
  it('com alergia, exige a marcação', () => {
    expect(healthConsent('Látex', false, null)).toBe('missing')
    expect(healthConsent('Látex', false, before)).toBe('missing')
  })
  it('mantém a data da primeira autorização', () => {
    expect(healthConsent('Látex', true, before)).toBe('keep')
    expect(healthConsent('Látex', true, null)).toBe('now')
    expect(healthConsent('Látex', true, undefined)).toBe('now')
  })
})
