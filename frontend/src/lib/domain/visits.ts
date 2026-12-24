/**
 * Contagem de visitas de cada cliente, guardada num documento só (settings/visitas).
 *
 * "Chamar de volta" precisava ler todos os atendimentos feitos, de todos os tempos, a cada abertura:
 * milhares de leituras da cota grátis e alguns segundos de celular travado. Agora a contagem fica
 * pronta num documento que já vem junto com as configurações (uma leitura). Cada atendimento marcado
 * como feito, desfeito, editado ou apagado acerta a linha daquela cliente, e uma vez por mês a
 * contagem é refeita do zero para corrigir o que tiver escapado (por exemplo, um aparelho com versão antiga).
 */
import type { VisitStats } from './clients'
import { round2, safeMoney } from './money'

/** Id do documento em settings */
export const VISITS_DOC = 'visitas'

/** Depois disso a contagem é refeita lendo todos os atendimentos feitos. */
export const VISITS_MAX_AGE_DAYS = 30

/** Como fica gravado: [quantas visitas, total gasto, última visita em milissegundos]. */
export type VisitRow = [number, number, number]

export interface VisitCount {
  stats: Map<string, VisitStats>
  /** Quando a contagem foi refeita do zero pela última vez */
  countedAt: Date | null
}

export function encodeVisit(s: VisitStats): VisitRow | null {
  if (!s.count || !s.last) return null
  return [s.count, round2(safeMoney(s.total)), s.last.getTime()]
}

export function encodeVisits(stats: Map<string, VisitStats>): Record<string, VisitRow> {
  const out: Record<string, VisitRow> = {}
  for (const [id, s] of stats) {
    const row = encodeVisit(s)
    if (row) out[id] = row
  }
  return out
}

function decodeRow(v: unknown): VisitStats | null {
  if (!Array.isArray(v) || v.length !== 3) return null
  const [count, total, last] = v
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1) return null
  if (typeof last !== 'number' || !Number.isFinite(last)) return null
  return { count, total: typeof total === 'number' && Number.isFinite(total) ? total : 0, last: new Date(last) }
}

/** Lê o documento gravado. Linhas estragadas são ignoradas; sem documento, null. */
export function decodeVisits(data: { v?: unknown; countedAt?: unknown } | null | undefined, toDate: (v: unknown) => Date | null): VisitCount | null {
  if (!data) return null
  const stats = new Map<string, VisitStats>()
  if (data.v && typeof data.v === 'object') {
    for (const [id, row] of Object.entries(data.v as Record<string, unknown>)) {
      const s = decodeRow(row)
      if (s) stats.set(id, s)
    }
  }
  return { stats, countedAt: toDate(data.countedAt) }
}

/** A contagem precisa ser refeita do zero (nunca foi feita, ou foi há mais de um mês). */
export function needsRecount(count: VisitCount | null, now: Date): boolean {
  if (!count?.countedAt) return true
  const age = now.getTime() - count.countedAt.getTime()
  return age < 0 || age > VISITS_MAX_AGE_DAYS * 86_400_000
}

/** Mudar este atendimento mexe na contagem de visitas? (só os feitos contam) */
export function touchesVisits(before: { status: string } | null, after: { status: string } | null): boolean {
  return before?.status === 'COMPLETED' || after?.status === 'COMPLETED'
}
