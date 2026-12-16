import { describe, expect, it } from 'vitest'
import {
  accessLabel, accessNotice, accessState, brazilDay, endOfPaidDay, firstDueDay, GRACE_DAYS, paidUntilAfter, planPrice, trialEnd,
} from './subscription'

const paid = endOfPaidDay(new Date(2027, 0, 10))
const at = (day: number, hour = 12) => new Date(2027, 0, day, hour)

describe('acesso por assinatura', () => {
  it('vale até o último instante do dia pago', () => {
    expect(paid).toEqual(new Date(2027, 0, 10, 23, 59, 59, 999))
    expect(accessState(paid, at(10, 23))).toBe('ending')
    expect(accessState(paid, at(11, 0))).toBe('late')
  })

  it('sem vencimento, nunca avisa nem bloqueia', () => {
    const far = new Date(2099, 0, 1)
    expect(accessState(null, far)).toBe('active')
    expect(accessNotice(null, far)).toBeNull()
    expect(accessLabel(null, far)).toBe('Sem vencimento')
  })

  it('avisa a partir de 3 dias antes, contando pelo calendário', () => {
    expect(accessNotice(paid, at(6, 23))).toBeNull()
    expect(accessNotice(paid, at(7, 0))?.title).toBe('A assinatura vence em 3 dias')
    expect(accessNotice(paid, at(9, 23))?.title).toBe('A assinatura vence amanhã')
    expect(accessNotice(paid, at(10, 1))).toEqual({
      state: 'ending', title: 'A assinatura vence hoje', text: 'O acesso está pago até 10/01/2027.',
    })
  })

  it('depois do vencimento, grava por mais 5 dias', () => {
    expect(GRACE_DAYS).toBe(5)
    expect(accessState(paid, at(15, 23))).toBe('late')
    expect(accessNotice(paid, at(12))?.text).toBe(
      'O vencimento foi em 10/01/2027. Sem o pagamento até 15/01/2027, o acesso fica só para consulta.',
    )
    expect(accessState(paid, at(16, 0))).toBe('readOnly')
    expect(accessNotice(paid, at(16))?.title).toBe('Acesso só para consulta')
  })

  it('resume a situação para o suporte', () => {
    expect(accessLabel(paid, at(1))).toBe('Pago até 10/01/2027')
    expect(accessLabel(paid, at(10))).toBe('Pago até 10/01/2027')
    expect(accessLabel(paid, at(12))).toBe('Venceu em 10/01/2027')
    expect(accessLabel(paid, at(20))).toBe('Só consulta: venceu em 10/01/2027')
  })
})

describe('planos e cobranças', () => {
  it('a conta aprovada ganha 14 dias', () => {
    expect(trialEnd(new Date(2026, 11, 20, 9))).toEqual(endOfPaidDay(new Date(2027, 0, 3)))
  })

  it('preço combinado vale só no mensal', () => {
    expect([planPrice('mensal', null), planPrice('anual', null)]).toEqual([49.9, 478.8])
    expect([planPrice('mensal', 39.9), planPrice('anual', 39.9)]).toEqual([39.9, null])
  })

  it('usa o dia do Brasil, e não o do servidor', () => {
    expect(brazilDay(new Date('2027-01-11T02:59:00Z'))).toBe('2027-01-10')
    expect(brazilDay(new Date('2027-01-11T03:00:00Z'))).toBe('2027-01-11')
  })

  it('a primeira cobrança vence no fim do acesso atual, ou hoje', () => {
    const now = new Date('2027-01-05T15:00:00Z')
    expect(firstDueDay(new Date('2027-01-11T02:59:59Z'), now)).toBe('2027-01-10')
    expect(firstDueDay(new Date('2026-12-01T02:59:59Z'), now)).toBe('2027-01-05')
  })

  it('a cobrança nunca vence nos dias 29, 30 e 31', () => {
    const due = (day: string) => firstDueDay(new Date(`${day}T23:59:59-03:00`), new Date('2026-01-01T12:00:00Z'))
    expect([due('2027-01-28'), due('2027-01-29'), due('2026-12-31')]).toEqual(['2027-01-28', '2027-02-01', '2027-01-01'])
  })

  it('o pagamento vale um período a partir do vencimento da cobrança', () => {
    const until = (dueDay: string, paidDay: string, cycle = 'MONTHLY') => paidUntilAfter({ dueDay, paidDay, cycle }).toISOString()
    expect(until('2027-01-10', '2026-12-28')).toBe('2027-02-11T02:59:59.999Z')
    expect(until('2027-01-10', '2027-01-15')).toBe('2027-02-11T02:59:59.999Z')
    expect(until('2027-01-10', '2026-12-28', 'YEARLY')).toBe('2028-01-11T02:59:59.999Z')
    expect(until('2027-01-31', '2027-01-31')).toBe('2027-03-01T02:59:59.999Z')
    expect(() => until('2027-01-10', '2027-01-10', 'WEEKLY')).toThrow('WEEKLY')
  })

  it('quem paga depois da tolerância conta a partir do pagamento', () => {
    expect(paidUntilAfter({ dueDay: '2027-01-10', paidDay: '2027-01-16', cycle: 'MONTHLY' }).toISOString()).toBe('2027-02-17T02:59:59.999Z')
  })
})
