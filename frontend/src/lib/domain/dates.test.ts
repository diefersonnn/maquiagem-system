import { describe, expect, it } from 'vitest'
import {
  combineDateTime, effectiveDay, greeting, greetingTitle, isUtcMidnight, longDay, nextSaturdayAfterTomorrow,
  parseDateInput, relativeDay, toDateInput, toTimeInput, untilLabel,
} from './dates'

describe('parseDateInput', () => {
  it('lê o dia digitado no fuso local, ao meio-dia', () => {
    const d = parseDateInput('2026-12-12')!
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 12, 12])
  })

  it('não cai no dia anterior (o erro do new Date("aaaa-mm-dd"))', () => {
    expect(toDateInput(parseDateInput('2026-12-12')!)).toBe('2026-12-12')
    expect(new Date('2026-12-12').getDate()).toBe(11) // o bug, no fuso de São Paulo
  })

  it('recusa datas inválidas', () => {
    expect(parseDateInput('2026-02-31')).toBeNull()
    expect(parseDateInput('12/12/2026')).toBeNull()
    expect(parseDateInput('')).toBeNull()
  })
})

describe('combineDateTime', () => {
  it('junta dia e hora locais', () => {
    const d = combineDateTime('2026-12-19', '09:30')!
    expect(toDateInput(d)).toBe('2026-12-19')
    expect(toTimeInput(d)).toBe('09:30')
  })

  it('recusa hora inválida', () => {
    expect(combineDateTime('2026-12-19', '25:00')).toBeNull()
    expect(combineDateTime('2026-12-19', '')).toBeNull()
  })
})

describe('effectiveDay', () => {
  const legacy = new Date(Date.UTC(2026, 11, 11, 0, 0, 0, 0)) // gravado com new Date('2026-12-11')

  it('mostra compras e lançamentos antigos pelo dia em UTC', () => {
    expect(isUtcMidnight(legacy)).toBe(true)
    expect(toDateInput(effectiveDay(legacy, false))).toBe('2026-12-11')
  })

  it('nunca mexe em receita de atendimento, mesmo à meia-noite UTC (atendimento às 21h)', () => {
    expect(effectiveDay(legacy, true)).toBe(legacy)
  })

  it('não mexe em datas novas, gravadas ao meio-dia local', () => {
    const fresh = parseDateInput('2026-12-11')!
    expect(effectiveDay(fresh, false)).toBe(fresh)
  })
})

describe('textos de data', () => {
  const now = new Date(2026, 11, 12, 10, 0) // sábado

  it('escreve o dia por extenso, em minúsculas', () => {
    expect(longDay(now)).toBe('sábado, 12 de dezembro')
  })

  it('usa Hoje, Ontem e Amanhã', () => {
    expect(relativeDay(new Date(2026, 11, 12, 20), now)).toBe('Hoje')
    expect(relativeDay(new Date(2026, 11, 11, 9), now)).toBe('Ontem')
    expect(relativeDay(new Date(2026, 11, 13, 9), now)).toBe('Amanhã')
    expect(relativeDay(new Date(2026, 11, 10, 9), now)).toBe('Qui, 10/12')
    expect(relativeDay(new Date(2026, 11, 19, 9), now)).toBe('Sáb, 19/12')
    expect(relativeDay(new Date(2026, 11, 20, 9), now)).toBe('Dom, 20/12')
  })

  it('diz quanto falta', () => {
    expect(untilLabel(new Date(2026, 11, 12, 10, 25), now)).toBe('em 25 min')
    expect(untilLabel(new Date(2026, 11, 12, 11, 0), now)).toBe('em 1 h')
    expect(untilLabel(new Date(2026, 11, 12, 11, 10), now)).toBe('em 1 h 10 min')
    expect(untilLabel(new Date(2026, 11, 12, 9, 40), now)).toBe('começou há 20 min')
  })

  it('cumprimenta conforme a hora', () => {
    expect(greeting(new Date(2026, 11, 12, 8))).toBe('Bom dia')
    expect(greeting(new Date(2026, 11, 12, 14))).toBe('Boa tarde')
    expect(greeting(new Date(2026, 11, 12, 19))).toBe('Boa noite')
  })
})

describe('greetingTitle', () => {
  const tarde = new Date(2026, 11, 12, 14)

  it('mostra o nome inteiro, não só a primeira palavra', () => {
    expect(greetingTitle(tarde, 'Ana Paula')).toBe('Boa tarde, Ana Paula')
  })

  it('tira os espaços sobrando', () => {
    expect(greetingTitle(tarde, '  Ana   Paula ')).toBe('Boa tarde, Ana Paula')
  })

  it('sem nome, só a saudação', () => {
    expect(greetingTitle(tarde, '   ')).toBe('Boa tarde')
  })
})

describe('nextSaturdayAfterTomorrow', () => {
  it('pula hoje e amanhã', () => {
    expect(toDateInput(nextSaturdayAfterTomorrow(new Date(2026, 11, 12)))).toBe('2026-12-19') // sábado
    expect(toDateInput(nextSaturdayAfterTomorrow(new Date(2026, 11, 10)))).toBe('2026-12-12') // quinta
    expect(toDateInput(nextSaturdayAfterTomorrow(new Date(2026, 11, 11)))).toBe('2026-12-19') // sexta
  })
})
