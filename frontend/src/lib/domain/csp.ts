/**
 * Política de segurança de conteúdo (CSP) do site estático. Funções puras, usadas pelo `csp.mjs`
 * depois do build: ele grava a política numa <meta> no topo de cada página.
 *
 * O Next põe scripts dentro do próprio HTML, diferentes em cada página. Por isso a política vai por página,
 * com o hash de cada um desses scripts: qualquer outro script escrito na página é recusado pelo navegador.
 * Só usa o que já vem no Node, para ele rodar este arquivo direto, sem o build.
 */
import { createHash } from 'node:crypto'

/** Onde o app busca dados: Firebase (banco e login) e os dois servidores da Cloudflare. */
const FIREBASE = [
  'https://firestore.googleapis.com',
  'https://identitytoolkit.googleapis.com',
  'https://securetoken.googleapis.com',
]

/** Só a origem (https://servidor.exemplo), sem caminho. Endereço inválido ou vazio fica de fora. */
export function originOf(url: string | undefined): string | null {
  if (!url?.trim()) return null
  try {
    const { protocol, origin } = new URL(url.trim())
    return protocol === 'https:' || protocol === 'http:' ? origin : null
  } catch {
    return null
  }
}

export interface CspEnv {
  NEXT_PUBLIC_BILLING_URL?: string
  NEXT_PUBLIC_PAGES_URL?: string
  /** Com a chave do reCAPTCHA, o App Check do Firebase liga e precisa destes endereços do Google */
  NEXT_PUBLIC_RECAPTCHA_SITE_KEY?: string
  /** Testes de tela: o app fala com o emulador deste computador (ver firebase.ts) */
  NEXT_PUBLIC_FIREBASE_EMULATOR?: string
  NEXT_PUBLIC_FIREBASE_PROJECT_ID?: string
}

/** Login e banco do emulador, só no build dos testes de tela (projeto demo-, que não existe no Firebase). */
const EMULATOR = ['http://127.0.0.1:9095', 'http://127.0.0.1:8085', 'ws://127.0.0.1:8085']

/**
 * Cloudflare Web Analytics: a Cloudflare põe sozinha o script beacon.min.js no fim de cada página, e ele manda
 * a contagem de visitas (sem cookies). Só o script e o envio; mais nada desse endereço.
 */
const ANALYTICS = {
  script: ['https://static.cloudflareinsights.com/beacon.min.js', 'https://static.cloudflareinsights.com/beacon.min.js/'],
  connect: ['https://cloudflareinsights.com/cdn-cgi/rum'],
}

/** O que o App Check (Fraud Defense, em google.com/recaptcha/enterprise) carrega: o script, o quadro invisível e a troca do token. */
const RECAPTCHA = {
  script: ['https://www.google.com/recaptcha/', 'https://www.gstatic.com/recaptcha/'],
  frame: ['https://www.google.com/recaptcha/', 'https://recaptcha.google.com/recaptcha/'],
  connect: ['https://content-firebaseappcheck.googleapis.com', 'https://www.google.com/recaptcha/'],
}

/** A política, sem os hashes dos scripts. */
export function buildPolicy(env: CspEnv, scriptHashes: string[]): string {
  const billing = originOf(env.NEXT_PUBLIC_BILLING_URL)
  const pages = originOf(env.NEXT_PUBLIC_PAGES_URL)
  const servers = [billing, pages].filter((o): o is string => o !== null)
  const emulator = env.NEXT_PUBLIC_FIREBASE_EMULATOR === '1' && !!env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.startsWith('demo-') ? EMULATOR : []
  const captcha = env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY?.trim() ? RECAPTCHA : { script: [], frame: [], connect: [] }
  const directives: [string, string[]][] = [
    ['default-src', ["'self'"]],
    ['script-src', ["'self'", ...scriptHashes.map(h => `'${h}'`), ...ANALYTICS.script, ...captcha.script]],
    // Os componentes usam style="" em poucos lugares, e a prévia de Minha página tem <style> próprio
    ['style-src', ["'self'", "'unsafe-inline'"]],
    // A foto de Minha página é lida no aparelho (data: e blob:); a prévia usa os arquivos do servidor das páginas
    ['img-src', ["'self'", 'data:', 'blob:', ...(pages ? [pages] : [])]],
    ['font-src', ["'self'", ...(pages ? [pages] : [])]],
    ['connect-src', ["'self'", ...FIREBASE, ...servers, ...ANALYTICS.connect, ...captcha.connect, ...emulator]],
    ['frame-src', ["'self'", ...captcha.frame]],
    ['worker-src', ["'self'"]],
    ['manifest-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'none'"]],
    // No iPhone, o arquivo de calendário vai num formulário ao servidor das páginas (lib/calendarFile.ts)
    ['form-action', ["'self'", ...(pages ? [pages] : [])]],
  ]
  return directives.map(([name, values]) => `${name} ${values.join(' ')}`).join('; ')
}

/** Hash (sha256, base64) do texto de cada <script> sem src da página. */
export function inlineScriptHashes(html: string): string[] {
  const hashes = new Set<string>()
  for (const match of html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (match[1] === '') continue
    hashes.add(`sha256-${createHash('sha256').update(match[1], 'utf8').digest('base64')}`)
  }
  return [...hashes]
}

/** Põe a <meta> logo depois do <head>, antes de qualquer script. Se já tiver uma, troca. */
export function withPolicy(html: string, policy: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy.replace(/"/g, '&quot;')}"/>`
  const clean = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*\/?>/i, '')
  if (!/<head[^>]*>/i.test(clean)) throw new Error('Página sem <head>: não dá para pôr a política de segurança.')
  return clean.replace(/<head[^>]*>/i, tag => tag + meta)
}

/** A página pronta: hashes dos scripts dela + política na <meta>. */
export function protectPage(html: string, env: CspEnv): string {
  const clean = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*\/?>/i, '')
  return withPolicy(clean, buildPolicy(env, inlineScriptHashes(clean)))
}
