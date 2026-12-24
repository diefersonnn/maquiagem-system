'use client'

/**
 * Colunas "Recebido por mês" do Resumo com as somas do próprio Firestore: cada soma custa uma
 * leitura a cada mil lançamentos, em vez de uma por lançamento. Precisa do índice composto
 * financials (type, date) do firestore.indexes.json. Sem o índice, ou sem internet, devolve erro
 * e o Resumo lê o ano todo, como antes.
 */
import { useEffect, useState } from 'react'
import { getAggregateFromServer, query, sum, Timestamp, where } from 'firebase/firestore'
import { tenantCol } from './paths'
import { monthEdges, startedMonths } from './domain/monthTotals'

export interface MonthSum { month: number; income: unknown; expense: unknown }

/** Somas já pedidas nesta aba, por ano: trocar de mês não pede de novo. */
const cache = new Map<string, { at: number; sums: MonthSum[] }>()
const FRESH_MS = 5 * 60_000

async function sumOf(type: 'INCOME' | 'EXPENSE', start: Date, end: Date): Promise<unknown> {
  const q = query(tenantCol('financials'), where('type', '==', type), where('date', '>=', Timestamp.fromDate(start)), where('date', '<', Timestamp.fromDate(end)))
  const snap = await getAggregateFromServer(q, { total: sum('value') })
  return snap.data().total
}

export async function readMonthSums(year: number, now = new Date()): Promise<MonthSum[]> {
  const edges = monthEdges(year)
  return Promise.all(startedMonths(year, now).map(async month => {
    const [income, expense] = await Promise.all([
      sumOf('INCOME', edges[month], edges[month + 1]),
      sumOf('EXPENSE', edges[month], edges[month + 1]),
    ])
    return { month, income, expense }
  }))
}

/** Somas do ano (null enquanto chegam); `failed` quando não deu para somar no banco. */
export function useMonthSums(year: number | null): { sums: MonthSum[] | null; failed: boolean } {
  const [state, setState] = useState<{ key: string; sums: MonthSum[] | null; failed: boolean } | null>(null)
  const key = year === null ? null : String(year)

  useEffect(() => {
    if (key === null) return
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < FRESH_MS) {
      setState({ key, sums: hit.sums, failed: false })
      return
    }
    let alive = true
    readMonthSums(Number(key)).then(
      sums => { cache.set(key, { at: Date.now(), sums }); if (alive) setState({ key, sums, failed: false }) },
      err => { console.warn('Somas do Resumo indisponíveis; lendo o ano todo', err); if (alive) setState({ key, sums: null, failed: true }) },
    )
    return () => { alive = false }
  }, [key])

  if (key === null || state?.key !== key) return { sums: null, failed: false }
  return { sums: state.sums, failed: state.failed }
}
