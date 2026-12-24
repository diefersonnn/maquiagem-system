/**
 * Totais de cada mês do ano para as colunas do Resumo, sem ler os lançamentos um por um.
 * Funções puras: os pedidos ao banco ficam em lib/monthTotals.ts.
 */
import { round2 } from './money'

export interface MonthTotals {
  income: number[]
  expense: number[]
}

/** Início de cada mês do ano e o começo do ano seguinte (13 marcos, no fuso do aparelho). */
export function monthEdges(year: number): Date[] {
  return Array.from({ length: 13 }, (_, i) => new Date(year, i, 1))
}

/** Meses que já começaram em `now` (os futuros não têm o que somar). */
export function startedMonths(year: number, now: Date): number[] {
  const edges = monthEdges(year)
  return Array.from({ length: 12 }, (_, i) => i).filter(i => edges[i].getTime() <= now.getTime())
}

/**
 * Junta as somas do banco e troca o mês aberto na tela pelo valor calculado dos lançamentos dele,
 * que é o exato (acompanha as mudanças na hora e os lançamentos antigos gravados à meia-noite em UTC).
 * Devolve null se alguma soma veio estragada: aí o Resumo lê o ano todo, como antes.
 */
export function mergeMonthTotals(
  sums: { month: number; income: unknown; expense: unknown }[],
  live: { month: number; income: number; expense: number } | null,
): MonthTotals | null {
  const income = Array(12).fill(0) as number[]
  const expense = Array(12).fill(0) as number[]
  for (const s of sums) {
    if (typeof s.income !== 'number' || !Number.isFinite(s.income)) return null
    if (typeof s.expense !== 'number' || !Number.isFinite(s.expense)) return null
    income[s.month] = round2(s.income)
    expense[s.month] = round2(s.expense)
  }
  if (live) {
    income[live.month] = live.income
    expense[live.month] = live.expense
  }
  return { income, expense }
}
