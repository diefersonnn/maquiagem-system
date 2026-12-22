/**
 * Registro de erros do app: o app manda só o tipo do erro, a tela, a versão e o arquivo e a linha
 * do código onde quebrou. Nada de mensagem, nome, e-mail ou dado de cliente: o que não estiver
 * no formato esperado é descartado. Fica só no registro do Worker (Cloudflare › blush-cobranca › Logs).
 */
const FIELDS = {
  tipo: /^[A-Za-z][A-Za-z0-9]{0,39}$/,
  tela: /^\/[a-z0-9-]{0,30}$/,
  versao: /^[a-f0-9]{0,12}$/,
  // Só arquivos do próprio build: /_next/static/chunks/abc123.js:1:2345
  onde: /^\/_next\/static\/[A-Za-z0-9_\-/.()[\]]{1,120}\.js:\d{1,7}:\d{1,7}$/,
}

/** O relatório limpo, ou null se não for um relatório do app. */
export function cleanReport(body) {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null
  const report = {}
  for (const [name, pattern] of Object.entries(FIELDS)) {
    const value = body[name]
    if (value === undefined || value === '') continue
    if (typeof value !== 'string' || !pattern.test(value)) return null
    report[name] = value
  }
  return report.tipo && report.tela ? report : null
}

/** Uma linha no registro. Só aceita pedidos do endereço do app. */
export async function appError(env, request) {
  if (request.headers.get('Origin') !== env.APP_ORIGIN) return {}
  const text = await request.text()
  if (text.length > 1000) return {}
  let body = null
  try { body = JSON.parse(text) } catch { /* fica null */ }
  const report = cleanReport(body)
  if (report) console.log(`Erro no app: ${report.tipo} em ${report.tela}${report.onde ? ` (${report.onde})` : ''}, versão ${report.versao || '?'}`)
  return {}
}
