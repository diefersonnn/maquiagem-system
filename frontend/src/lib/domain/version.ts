/** Versão do app: oferece atualizar quem ficou com o app aberto numa versão antiga. Funções puras. */

/** De quanto em quanto tempo, com o app aberto, confere se saiu versão nova. */
export const VERSION_CHECK_MS = 30 * 60_000

/** Só oferece quando as duas versões são conhecidas e diferentes (no computador, sem git, não há versão). */
export function hasNewVersion(current: string, published: unknown): boolean {
  if (!current || typeof published !== 'string' || !published.trim()) return false
  return published.trim() !== current
}

/** O texto de /versao.json, ou '' se não der para ler. */
export function readPublished(json: unknown): string {
  if (typeof json !== 'object' || json === null) return ''
  const value = (json as { version?: unknown }).version
  return typeof value === 'string' ? value.trim() : ''
}
