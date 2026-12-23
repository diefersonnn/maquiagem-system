/**
 * Dinheiro dos atendimentos. Funções puras: decidem o que gravar, mas não gravam.
 *
 * Regras da receita de um atendimento:
 * - Sinal (kind 'deposit'): existe enquanto o atendimento tiver sinal > 0, em qualquer status
 *   (falta não devolve o sinal). Data: quando foi registrado.
 * - Restante (kind 'balance'): valor − sinal, só enquanto o atendimento estiver Feito.
 *   Data: a do atendimento. Receitas antigas sem "kind" contam como restante (valor cheio).
 * - Editar o atendimento atualiza a receita; tirar o Feito apaga o restante.
 */
import type { AppointmentStatus } from '@/types'
import { isValidMoney, round2, safeMoney } from './money'
import { isActive, isOpen } from './status'

export interface SyncAppointment {
  id: string
  status: AppointmentStatus
  value: number
  deposit: number
  date: Date
  clientId: string | null
  paymentMethodId: string | null
  clientName: string
  serviceName: string
}

export interface LinkedFinancial {
  id: string
  kind: string | null
  value: number
  date: Date
  paymentMethodId: string | null
  description: string
  clientId: string | null
}

export interface IncomeFields {
  type: 'INCOME'
  kind: 'deposit' | 'balance'
  appointmentId: string
  clientId: string | null
  paymentMethodId: string | null
  description: string
  value: number
  date: Date
  category: string
}

export type IncomeChanges = Partial<Pick<IncomeFields, 'value' | 'date' | 'paymentMethodId' | 'description' | 'clientId'>>

export type FinancialOp =
  | { op: 'create'; fields: IncomeFields }
  | { op: 'update'; id: string; fields: IncomeChanges }
  | { op: 'delete'; id: string }

function changesFor(current: LinkedFinancial, wanted: IncomeChanges): IncomeChanges | null {
  const out: IncomeChanges = {}
  if (wanted.value !== undefined && Math.abs(current.value - wanted.value) > 0.004) out.value = wanted.value
  if (wanted.date !== undefined && current.date.getTime() !== wanted.date.getTime()) out.date = wanted.date
  if (wanted.paymentMethodId !== undefined && current.paymentMethodId !== wanted.paymentMethodId) out.paymentMethodId = wanted.paymentMethodId
  if (wanted.description !== undefined && current.description !== wanted.description) out.description = wanted.description
  if (wanted.clientId !== undefined && current.clientId !== wanted.clientId) out.clientId = wanted.clientId
  return Object.keys(out).length ? out : null
}

/**
 * O serviço dentro da descrição de uma receita de atendimento ("Sinal: Noiva - Ana Souza" → "Noiva"),
 * para o Caixa mostrar a cliente primeiro. Fora desse formato (nome trocado depois, texto antigo),
 * devolve null: a tela mostra a descrição inteira.
 */
export function serviceFromDescription(description: string, clientName: string): string | null {
  const label = description.replace(/^Sinal: /, '')
  const end = ` - ${clientName}`
  if (!clientName || !label.endsWith(end)) return null
  return label.slice(0, -end.length).trim() || null
}

export function planAppointmentFinancials(apt: SyncAppointment, linked: LinkedFinancial[], now: Date): FinancialOp[] {
  const ops: FinancialOp[] = []
  const value = safeMoney(apt.value)
  const deposit = Math.min(safeMoney(apt.deposit), value)
  const label = `${apt.serviceName} - ${apt.clientName}`
  const deposits = linked.filter(f => f.kind === 'deposit')
  const balances = linked.filter(f => f.kind !== 'deposit')

  // Sinal
  if (deposit > 0) {
    const [first, ...extra] = deposits
    const description = `Sinal: ${label}`
    if (!first) {
      ops.push({
        op: 'create',
        fields: {
          type: 'INCOME', kind: 'deposit', appointmentId: apt.id, clientId: apt.clientId,
          paymentMethodId: apt.paymentMethodId, description, value: deposit, date: now, category: 'Sinal',
        },
      })
    } else {
      const changes = changesFor(first, { value: deposit, description, clientId: apt.clientId })
      if (changes) ops.push({ op: 'update', id: first.id, fields: changes })
    }
    extra.forEach(f => ops.push({ op: 'delete', id: f.id }))
  } else {
    deposits.forEach(f => ops.push({ op: 'delete', id: f.id }))
  }

  // Restante (ou valor cheio, quando não há sinal)
  const balance = round2(value - deposit)
  if (apt.status === 'COMPLETED' && balance > 0) {
    const [first, ...extra] = balances
    if (!first) {
      ops.push({
        op: 'create',
        fields: {
          type: 'INCOME', kind: 'balance', appointmentId: apt.id, clientId: apt.clientId,
          paymentMethodId: apt.paymentMethodId, description: label, value: balance, date: apt.date, category: 'Atendimento',
        },
      })
    } else {
      const changes = changesFor(first, {
        value: balance, date: apt.date, paymentMethodId: apt.paymentMethodId, description: label, clientId: apt.clientId,
      })
      if (changes) ops.push({ op: 'update', id: first.id, fields: changes })
    }
    extra.forEach(f => ops.push({ op: 'delete', id: f.id }))
  } else {
    balances.forEach(f => ops.push({ op: 'delete', id: f.id }))
  }

  return ops
}

// ─── Somas ───────────────────────────────────────────────────────────────────

export function sumValues(items: { value: number }[]): number {
  return round2(items.reduce((s, i) => s + safeMoney(i.value), 0))
}

interface MoneyAppointment {
  status: AppointmentStatus
  value: number
  deposit: number
}

/** O que ainda falta receber de um atendimento: valor − sinal. */
export function remaining(apt: { value: number; deposit: number }): number {
  const value = safeMoney(apt.value)
  return round2(Math.max(0, value - Math.min(safeMoney(apt.deposit), value)))
}

/** "A receber": restante dos atendimentos ainda sem desfecho. */
export function receivable(apts: MoneyAppointment[]): number {
  return round2(apts.filter(a => isOpen(a.status)).reduce((s, a) => s + remaining(a), 0))
}

/** "Previsto": valor de tudo que não foi cancelado nem faltou. */
export function expectedTotal(apts: MoneyAppointment[]): number {
  return round2(apts.filter(a => isActive(a.status)).reduce((s, a) => s + safeMoney(a.value), 0))
}

export function groupByName<T>(items: T[], nameOf: (item: T) => string, valueOf: (item: T) => number): { name: string; value: number; count: number }[] {
  const map = new Map<string, { name: string; value: number; count: number }>()
  for (const item of items) {
    const name = nameOf(item)
    const entry = map.get(name) ?? { name, value: 0, count: 0 }
    entry.value = round2(entry.value + safeMoney(valueOf(item)))
    entry.count++
    map.set(name, entry)
  }
  return Array.from(map.values()).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'pt-BR'))
}

/** Resumo do "Fechar o dia" a partir dos atendimentos do dia. */
export function dayCloseSummary<T extends MoneyAppointment & { paymentMethodId: string | null }>(
  apts: T[],
  methodName: (id: string | null) => string,
) {
  const done = apts.filter(a => a.status === 'COMPLETED')
  const considered = apts.filter(a => a.status !== 'CANCELLED')
  const byMethod = groupByName(done.filter(a => remaining(a) > 0), a => methodName(a.paymentMethodId), a => remaining(a))
  return {
    received: round2(done.reduce((s, a) => s + remaining(a), 0)),
    depositsBefore: round2(done.reduce((s, a) => s + Math.min(safeMoney(a.deposit), safeMoney(a.value)), 0)),
    byMethod,
    marked: considered.filter(a => !isOpen(a.status)).length,
    total: considered.length,
  }
}

export function isValidAmount(n: unknown): n is number {
  return isValidMoney(n)
}
