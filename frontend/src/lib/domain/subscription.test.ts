import { describe, expect, it } from 'vitest'
import {
  accessLabel, accessNotice, accessState, brazilDay, CANCEL_NOTE_MAX, cleanCancelReason, cleanDocument, dayText, endOfPaidDay, firstDueDay, GRACE_DAYS, MIN_PRICE, paidUntilAfter, PLANS, planPrice, readOnlyFrom, trialEnd,
} from './subscription'

const paid = endOfPaidDay(new Date(2027, 0, 10))
const at = (day: number, hour = 12) => new Date(2027, 0, day, hour)
const notice = (now: Date, paidUntil: Date | null = paid, autoRenew = false) => accessNotice({ paidUntil, autoRenew }, now)

describe('acesso por assinatura', () => {
  it('vale até o último instante do dia pago', () => {
    expect(paid).toEqual(new Date(2027, 0, 10, 23, 59, 59, 999))
    expect(accessState(paid, at(10, 23))).toBe('ending')
    expect(accessState(paid, at(11, 0))).toBe('late')
  })

  it('sem vencimento, nunca avisa nem bloqueia', () => {
    const far = new Date(2099, 0, 1)
    expect(accessState(null, far)).toBe('active')
    expect(notice(far, null)).toBeNull()
    expect(accessLabel(null, far)).toBe('Sem vencimento')
  })

  it('avisa a partir de 3 dias antes, contando pelo calendário', () => {
    expect(notice(at(6, 23))).toBeNull()
    expect(notice(at(7, 0))?.title).toBe('O acesso vence em 3 dias')
    expect(notice(at(9, 23))?.title).toBe('O acesso vence amanhã')
    expect(notice(at(10, 1))).toEqual({
      state: 'ending', title: 'O acesso vence hoje', text: 'Para continuar gravando, pague a assinatura até 10/01/2027.',
    })
  })

  it('com o cartão salvo, só avisa se a cobrança falhar', () => {
    expect(notice(at(10), paid, true)).toBeNull()
    expect(notice(at(11), paid, true)?.state).toBe('late')
  })

  it('depois do vencimento, grava por mais 5 dias', () => {
    expect(GRACE_DAYS).toBe(5)
    expect(accessState(paid, at(15, 23))).toBe('late')
    expect(notice(at(12))?.text).toBe(
      'O vencimento foi em 10/01/2027. Sem o pagamento até 15/01/2027, ele fica só para consulta.',
    )
    expect(accessState(paid, at(16, 0))).toBe('readOnly')
    expect(notice(at(16))?.title).toBe('Acesso só para consulta')
  })

  it('resume a situação para o suporte', () => {
    expect(accessLabel(paid, at(1))).toBe('Acesso até 10/01/2027')
    expect(accessLabel(paid, at(10))).toBe('Acesso até 10/01/2027')
    expect(accessLabel(paid, at(12))).toBe('Venceu em 10/01/2027')
    expect(accessLabel(paid, at(20))).toBe('Só consulta: venceu em 10/01/2027')
  })
})

describe('planos e cobranças', () => {
  it('a conta aprovada ganha 14 dias', () => {
    expect(trialEnd(new Date(2026, 11, 20, 9))).toEqual(endOfPaidDay(new Date(2027, 0, 3)))
  })

  it('preço combinado vale só no mensal', () => {
    expect([planPrice('mensal', null), planPrice('anual', null)]).toEqual([39.9, 418.8])
    expect([planPrice('mensal', 34.9), planPrice('anual', 34.9)]).toEqual([34.9, null])
  })

  it('todo plano custa pelo menos o mínimo do Asaas', () => {
    for (const { price } of Object.values(PLANS)) expect(price).toBeGreaterThanOrEqual(MIN_PRICE)
  })

  it('a devolução deixa a conta só para consulta na hora, até com o relógio de quem confere um pouco atrasado', () => {
    const now = new Date(2027, 0, 10, 9)
    expect(accessState(readOnlyFrom(now), now)).toBe('readOnly')
    expect(accessState(readOnlyFrom(now), new Date(now.getTime() - 30_000))).toBe('readOnly')
    expect(accessNotice({ paidUntil: readOnlyFrom(now), autoRenew: false }, now)?.title).toBe('Acesso só para consulta')
  })

  it('lê CPF e CNPJ, também com letras', () => {
    expect([cleanDocument('249.715.637-92'), cleanDocument(' 12.abc.345/01de-35 ')]).toEqual(['24971563792', '12ABC34501DE35'])
    for (const raw of ['', '123', 'ABCDEFGHIJK', '12.abc.345/01de-3x', 24971563792, null]) expect(cleanDocument(raw)).toBeNull()
  })

  it('usa o dia do Brasil, e não o do servidor', () => {
    expect(brazilDay(new Date('2027-01-11T02:59:00Z'))).toBe('2027-01-10')
    expect(brazilDay(new Date('2027-01-11T03:00:00Z'))).toBe('2027-01-11')
    expect(dayText('2027-01-10')).toBe('10/01/2027')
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

describe('motivo do cancelamento', () => {
  it('aceita só os motivos da lista, e o comentário numa linha e com tamanho limitado', () => {
    expect(cleanCancelReason({ motivo: 'preco', comentario: '  caro\n\npara mim  ' })).toEqual({ reason: 'O preço', note: 'caro para mim' })
    expect(cleanCancelReason({ motivo: 'toString' }).reason).toBeNull()
    expect(cleanCancelReason({ motivo: 5, comentario: 5 })).toEqual({ reason: null, note: '' })
    expect(cleanCancelReason(null)).toEqual({ reason: null, note: '' })
    expect(cleanCancelReason({ comentario: 'x'.repeat(500) }).note).toHaveLength(CANCEL_NOTE_MAX)
  })
})
