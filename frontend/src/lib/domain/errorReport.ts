/**
 * Relatório de erro que o app manda para o servidor de cobrança: só o tipo, a tela, a versão e o
 * ponto do código. Nunca a mensagem, que pode ter nome ou dado de cliente. Funções puras.
 */

export const MAX_REPORTS_PER_DAY = 5

export interface ErrorReport {
  tipo: string
  tela: string
  versao: string
  onde?: string
}

/** Primeiro ponto do código do próprio app na pilha: /_next/static/chunks/abc.js:1:2345 */
function firstFrame(stack: string): string | undefined {
  const match = stack.match(/(\/_next\/static\/[A-Za-z0-9_\-/.()[\]]{1,120}\.js:\d{1,7}:\d{1,7})/)
  return match?.[1]
}

export function buildReport(error: unknown, pathname: string, version: string): ErrorReport {
  const err = error instanceof Error ? error : null
  const tipo = /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(err?.name ?? '') ? err!.name : 'Erro'
  const tela = (pathname.match(/^\/[a-z0-9-]{0,30}/)?.[0] ?? '/')
  const onde = err?.stack ? firstFrame(err.stack) : undefined
  return { tipo, tela, versao: /^[a-f0-9]{0,12}$/.test(version) ? version : '', ...(onde && { onde }) }
}

/** No máximo 5 por aparelho a cada 24 horas. Devolve a lista nova de envios, ou null para não mandar. */
export function allowReport(sentAt: number[], now: number): number[] | null {
  const recent = sentAt.filter(t => Number.isFinite(t) && now - t < 24 * 3600_000 && t <= now)
  if (recent.length >= MAX_REPORTS_PER_DAY) return null
  return [...recent, now]
}
