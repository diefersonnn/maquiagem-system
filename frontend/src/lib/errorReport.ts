/** Manda o relatório de erro (sem dado nenhum de pessoa) para o servidor de cobrança. Veja domain/errorReport.ts. */
import { allowReport, buildReport } from './domain/errorReport'
import { serverUrl } from './server'

const URL_ERRO = serverUrl(process.env.NEXT_PUBLIC_BILLING_URL)
const VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? ''
const KEY = 'errorReports'

export function reportError(error: unknown) {
  if (!URL_ERRO || typeof window === 'undefined' || process.env.NODE_ENV !== 'production') return
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    const next = allowReport(Array.isArray(saved) ? saved.map(Number) : [], Date.now())
    if (!next) return
    localStorage.setItem(KEY, JSON.stringify(next))
    // Texto simples: o navegador manda sem pedir licença antes (sem preflight)
    fetch(`${URL_ERRO}/erro`, {
      method: 'POST',
      body: JSON.stringify(buildReport(error, window.location.pathname, VERSION)),
      headers: { 'Content-Type': 'text/plain' },
      keepalive: true,
    }).catch(() => { /* sem internet: fica sem registro */ })
  } catch { /* o registro nunca pode atrapalhar o app */ }
}
