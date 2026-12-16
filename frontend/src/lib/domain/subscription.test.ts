import { describe, expect, it } from 'vitest'
import { accessLabel, accessNotice, accessState, endOfPaidDay, GRACE_DAYS } from './subscription'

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
