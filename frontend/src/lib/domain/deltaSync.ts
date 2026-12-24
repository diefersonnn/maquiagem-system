/**
 * Regras da leitura "só o que mudou" do cadastro de clientes (lib/syncedClients.ts). Funções puras.
 *
 * Depois de 30 minutos sem ouvir uma consulta, o Firestore cobra de novo todos os documentos dela.
 * Com 300 clientes, cada abertura do app depois de uma pausa custava 300 leituras. Agora o aparelho
 * usa o que já tem guardado e pede ao banco só os cadastros com updatedAt mais novo. Exclusões não
 * aparecem nessa consulta: ficam anotadas em settings/apagados. Uma vez por semana, ou quando o
 * guardado parece incompleto, lê tudo de novo.
 */

/** Id do documento em settings com os cadastros excluídos: { v: { [id]: data } } */
export const DELETED_DOC = 'apagados'

/** De quanto em quanto tempo a lista inteira é lida de novo, para corrigir qualquer desvio. */
export const FULL_SYNC_DAYS = 7

/**
 * Folga na data de corte. A hora vem do servidor (serverTimestamp), e cada resposta do banco já traz
 * tudo o que foi gravado até ela: não precisa de folga. Com folga, uma importação de centenas de
 * contatos de uma vez seria pedida de novo a cada abertura.
 */
export const OVERLAP_MS = 0

export interface SyncMeta {
  /** Última leitura completa (milissegundos) */
  full: number
  /** Quantos cadastros havia nela */
  count: number
}

export function parseSyncMeta(raw: string | null): SyncMeta | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Partial<SyncMeta>
    return typeof v.full === 'number' && typeof v.count === 'number' ? { full: v.full, count: v.count } : null
  } catch {
    return null
  }
}

/**
 * Precisa ler tudo: nunca leu, passou a semana, o relógio voltou, ou o aparelho guarda bem menos
 * cadastros do que havia na última leitura completa (o navegador pode ter apagado parte do guardado).
 */
export function needsFullSync(meta: SyncMeta | null, cachedCount: number, now: number): boolean {
  if (!meta || cachedCount === 0) return true
  const age = now - meta.full
  if (age < 0 || age > FULL_SYNC_DAYS * 86_400_000) return true
  return cachedCount < Math.floor(meta.count * 0.9)
}

/** Data de corte: a gravação mais nova que o aparelho já tem, com folga. null = sem datas, lê tudo. */
export function deltaCutoff(times: (number | null)[]): number | null {
  let max = -Infinity
  for (const t of times) if (t !== null && Number.isFinite(t) && t > max) max = t
  return max === -Infinity ? null : max - OVERLAP_MS
}

/** Ids excluídos anotados em settings/apagados. */
export function decodeDeleted(data: { v?: unknown } | null | undefined): Set<string> {
  const out = new Set<string>()
  if (data?.v && typeof data.v === 'object') for (const id of Object.keys(data.v as object)) out.add(id)
  return out
}
