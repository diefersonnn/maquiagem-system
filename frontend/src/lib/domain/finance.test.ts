import { describe, expect, it } from 'vitest'
import type { AppointmentStatus } from '@/types'
import {
  dayCloseSummary, expectedTotal, planAppointmentFinancials, receivable, remaining, serviceFromDescription,
  type LinkedFinancial, type SyncAppointment,
} from './finance'

const NOW = new Date(2026, 11, 12, 18, 0)
const APT_DATE = new Date(2026, 11, 12, 14, 15)

function apt(over: Partial<SyncAppointment> = {}): SyncAppointment {
  return {
    id: 'a1', status: 'COMPLETED', value: 650, deposit: 0, date: APT_DATE, clientId: 'c1',
    paymentMethodId: 'pix', clientName: 'Yasmin Martins', serviceName: 'Noiva', ...over,
  }
}

function fin(over: Partial<LinkedFinancial> = {}): LinkedFinancial {
  return {
    id: 'f1', kind: null, value: 650, date: APT_DATE, paymentMethodId: 'pix',
    description: 'Noiva - Yasmin Martins', clientId: 'c1', ...over,
  }
}

describe('serviceFromDescription', () => {
  it('separa o serviço do nome, no restante e no sinal', () => {
    for (const over of [{}, { deposit: 200 }]) {
      for (const op of planAppointmentFinancials(apt(over), [], NOW)) {
        expect(op.op === 'create' && serviceFromDescription(op.fields.description, 'Yasmin Martins')).toBe('Noiva')
      }
    }
  })

  it('aceita hífen no serviço e no nome', () => {
    expect(serviceFromDescription('Noiva - prova - Ana - irmã da Bia', 'Ana - irmã da Bia')).toBe('Noiva - prova')
  })

  it('fora do formato, não adivinha', () => {
    expect(serviceFromDescription('Noiva - Yasmin Martins', 'Yasmin Souza')).toBeNull()
    expect(serviceFromDescription('Acerto do mês', 'Yasmin Martins')).toBeNull()
    expect(serviceFromDescription(' - Yasmin Martins', 'Yasmin Martins')).toBeNull()
    expect(serviceFromDescription('Noiva - ', '')).toBeNull()
  })
})

describe('planAppointmentFinancials', () => {
  it('cria a receita ao marcar Feito', () => {
    const ops = planAppointmentFinancials(apt(), [], NOW)
    expect(ops).toHaveLength(1)
    expect(ops[0]).toMatchObject({ op: 'create', fields: { kind: 'balance', value: 650, date: APT_DATE, category: 'Atendimento' } })
  })

  it('separa sinal (na data em que foi pago) e restante (na data do atendimento)', () => {
    const ops = planAppointmentFinancials(apt({ deposit: 200 }), [], NOW)
    expect(ops).toEqual([
      expect.objectContaining({ op: 'create', fields: expect.objectContaining({ kind: 'deposit', value: 200, date: NOW }) }),
      expect.objectContaining({ op: 'create', fields: expect.objectContaining({ kind: 'balance', value: 450, date: APT_DATE }) }),
    ])
  })

  it('agendado com sinal: só o sinal entra no caixa', () => {
    const ops = planAppointmentFinancials(apt({ status: 'SCHEDULED', deposit: 200 }), [], NOW)
    expect(ops).toHaveLength(1)
    expect(ops[0]).toMatchObject({ op: 'create', fields: { kind: 'deposit', value: 200 } })
  })

  it('valor editado depois chega na receita antiga (sem "kind")', () => {
    const ops = planAppointmentFinancials(apt({ value: 680 }), [fin()], NOW)
    expect(ops).toEqual([{ op: 'update', id: 'f1', fields: { value: 680 } }])
  })

  it('sem mudanças, não grava nada', () => {
    expect(planAppointmentFinancials(apt(), [fin()], NOW)).toEqual([])
  })

  it('tirar o Feito apaga o restante, mas mantém o sinal', () => {
    const linked = [fin({ id: 'dep', kind: 'deposit', value: 200, description: 'Sinal: Noiva - Yasmin Martins', date: NOW }), fin({ id: 'bal', kind: 'balance', value: 450 })]
    for (const status of ['SCHEDULED', 'NO_SHOW', 'CANCELLED'] as AppointmentStatus[]) {
      expect(planAppointmentFinancials(apt({ status, deposit: 200 }), linked, NOW)).toEqual([{ op: 'delete', id: 'bal' }])
    }
  })

  it('tirar o sinal apaga a receita do sinal', () => {
    const linked = [fin({ id: 'dep', kind: 'deposit', value: 200, description: 'Sinal: Noiva - Yasmin Martins' })]
    expect(planAppointmentFinancials(apt({ status: 'SCHEDULED', deposit: 0 }), linked, NOW)).toEqual([{ op: 'delete', id: 'dep' }])
  })

  it('remove receitas duplicadas do mesmo atendimento', () => {
    const ops = planAppointmentFinancials(apt(), [fin({ id: 'f1' }), fin({ id: 'f2' })], NOW)
    expect(ops).toEqual([{ op: 'delete', id: 'f2' }])
  })

  it('acompanha data, forma de pagamento e nomes', () => {
    const moved = new Date(2026, 11, 13, 10)
    const ops = planAppointmentFinancials(apt({ date: moved, paymentMethodId: 'card', clientName: 'Yasmin M. Silva' }), [fin()], NOW)
    expect(ops).toEqual([{
      op: 'update', id: 'f1',
      fields: { date: moved, paymentMethodId: 'card', description: 'Noiva - Yasmin M. Silva' },
    }])
  })

  it('sinal maior que o valor fica limitado ao valor, sem restante negativo', () => {
    const ops = planAppointmentFinancials(apt({ value: 100, deposit: 150 }), [], NOW)
    expect(ops).toEqual([expect.objectContaining({ op: 'create', fields: expect.objectContaining({ kind: 'deposit', value: 100 }) })])
  })

  it('valor quebrado (NaN) não vira receita', () => {
    expect(planAppointmentFinancials(apt({ value: Number.NaN }), [], NOW)).toEqual([])
  })
})

describe('Feito seguido de Desfazer', () => {
  let nextId = 0
  /** Aplica o plano numa lista, como o banco faria. */
  const apply = (list: LinkedFinancial[], over: Partial<SyncAppointment>) =>
    planAppointmentFinancials(apt(over), list, NOW).reduce<LinkedFinancial[]>((now, op) => {
      if (op.op === 'create') return [...now, { ...op.fields, id: `novo-${nextId++}` }]
      if (op.op === 'delete') return now.filter(f => f.id !== op.id)
      return now.map(f => (f.id === op.id ? { ...f, ...op.fields } : f))
    }, list)

  it.each(['SCHEDULED', 'CONFIRMED'] as const)('deixa o Caixa como estava, com e sem sinal (%s)', status => {
    for (const deposit of [0, 200]) {
      const before = apply([], { status, deposit })
      expect(before).toHaveLength(deposit ? 1 : 0)
      for (const marked of ['COMPLETED', 'NO_SHOW'] as const) {
        const after = apply(before, { status: marked, deposit })
        expect(after).toHaveLength((deposit ? 1 : 0) + (marked === 'COMPLETED' ? 1 : 0))
        expect(apply(after, { status, deposit })).toEqual(before)
      }
    }
  })
})

describe('somas', () => {
  const list = [
    { status: 'SCHEDULED' as const, value: 650, deposit: 200, paymentMethodId: null },
    { status: 'CONFIRMED' as const, value: 150, deposit: 0, paymentMethodId: null },
    { status: 'COMPLETED' as const, value: 120, deposit: 0, paymentMethodId: 'pix' },
    { status: 'COMPLETED' as const, value: 180, deposit: 50, paymentMethodId: 'card' },
    { status: 'NO_SHOW' as const, value: 150, deposit: 0, paymentMethodId: null },
    { status: 'CANCELLED' as const, value: 90, deposit: 0, paymentMethodId: null },
  ]

  it('a receber = restante dos que ainda não têm desfecho', () => {
    expect(receivable(list)).toBe(600)
    expect(remaining({ value: 650, deposit: 200 })).toBe(450)
  })

  it('previsto ignora cancelados e faltas', () => {
    expect(expectedTotal(list)).toBe(1100)
  })

  it('resume o fechamento do dia', () => {
    const names: Record<string, string> = { pix: 'Pix', card: 'Cartão' }
    const s = dayCloseSummary(list, id => (id ? names[id] : 'Sem forma'))
    expect(s.received).toBe(250)
    expect(s.depositsBefore).toBe(50)
    expect(s.byMethod).toEqual([{ name: 'Cartão', value: 130, count: 1 }, { name: 'Pix', value: 120, count: 1 }])
    expect(s.marked).toBe(3)
    expect(s.total).toBe(5)
  })
})
