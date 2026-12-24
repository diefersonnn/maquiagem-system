/**
 * Páginas públicas das profissionais. Nenhuma chave fica aqui: quem publica é conferido pelo próprio login.
 *
 *   GET    ana.<domínio>/       a página (no endereço de teste, /ana)
 *   GET    ana.<domínio>/foto   a foto
 *   GET    /sitemap.xml         o mapa das páginas para o Google: só as que estão no ar e não pediram para ficar fora
 *   GET    /api/pagina          a página de quem chamou, no ar ou não
 *   PUT    /api/pagina          grava e põe no ar
 *   DELETE /api/pagina          tira do ar
 *   PUT    /api/horarios        troca os horários livres (só dia e hora) que a página mostra
 *   ...    /api/google/...      atendimentos no Google Agenda (ver google.mjs)
 *   GET    /api/saude           { ok: true } se as variáveis estão certas e o banco responde, para o monitor
 *
 * O suporte usa os mesmos três, com ?espaco=, e só no espaço em que entrou.
 */
import { callerAccount } from '../cobranca/firebase.mjs'
import { UserError } from '../cobranca/erro.mjs'
import { PLATFORM_NAME } from '../frontend/src/lib/brand.ts'
import { cleanPage, cleanPhoto, slugProblem } from '../frontend/src/lib/domain/publicPage.ts'
import { renderMissing, renderPage } from '../frontend/src/lib/domain/publicPageHtml.ts'
import { accessState, READ_ONLY_MESSAGE } from '../frontend/src/lib/domain/subscription.ts'
import { cleanTimes, pageDays, upcomingTimes } from '../frontend/src/lib/domain/publicTimes.ts'
import {
  chooseCalendar, confirmConnect, disconnect, finishConnect, googleReady, returnPage, linkState, listCalendars, startConnect, syncEvents,
} from './google.mjs'
import { pageOfSpace, publicPage, publicPhoto, publish, saveTimes, searchablePages, takeOffline, timesOf } from './banco.mjs'

/** Nome que recebe o app: pagina.<domínio>/api/pagina */
const SERVER_NAME = 'pagina'

/** Endereço de uma página. Sem o domínio (PAGES_DOMAIN), é uma pasta do endereço de teste. */
const linkTo = (slug, env, origin) => (env.PAGES_DOMAIN ? `https://${slug}.${env.PAGES_DOMAIN}` : `${origin}/${slug}`)

/** De qual página o endereço fala, e o resto do caminho. */
function target({ hostname, pathname }, domain) {
  const name = domain && hostname.endsWith(`.${domain}`) ? hostname.slice(0, -domain.length - 1) : SERVER_NAME
  if (name !== SERVER_NAME) return { slug: name, path: pathname }
  const [, slug, ...rest] = pathname.split('/')
  return { slug, path: `/${rest.join('/')}` }
}

const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  // Depois da primeira visita, o navegador só abre as páginas por https, mesmo num Wi-Fi que tente desviar
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
}

async function visit(env, url) {
  // Os endereços de teste ficam fora das buscas
  const headers = { ...SECURITY, ...(!env.PAGES_DOMAIN && { 'X-Robots-Tag': 'noindex' }) }
  const { slug, path } = target(url, env.PAGES_DOMAIN)
  if (env.PAGES_DOMAIN && slug === 'www') return Response.redirect(`https://${env.PAGES_DOMAIN}/`, 301)

  // Só pergunta ao banco se o endereço puder existir
  const known = slugProblem(slug) === null
  if (known && path === '/foto') {
    const photo = await publicPhoto(env.DB, slug)
    // O endereço da foto muda a cada publicação (?v=), então ela pode ficar guardada no aparelho
    if (photo) return new Response(Uint8Array.fromBase64(photo), { headers: { ...headers, 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' } })
  }
  const page = known && path === '/' ? await publicPage(env.DB, slug) : null
  const link = page && linkTo(slug, env, url.origin)
  const html = page
    ? renderPage(page, {
      platform: PLATFORM_NAME,
      platformUrl: env.PAGES_DOMAIN ? `https://${env.PAGES_DOMAIN}` : '',
      url: link,
      photo: page.hasPhoto ? `${link}/foto?v=${page.updatedAt}` : '',
      shareImage: `${url.origin}/compartilhar.png`,
      assets: '',
      days: page.showTimes ? pageDays(upcomingTimes(await timesOf(env.DB, page.space), Date.now())) : [],
    })
    : renderMissing('')
  return new Response(html, { status: page ? 200 : 404, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' } })
}

/** O mapa das páginas (pagina.<domínio>/sitemap.xml). O robots.txt do site aponta para ele. */
async function sitemap(env, url) {
  const pages = await searchablePages(env.DB)
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(p => `<url><loc>${linkTo(p.slug, env, url.origin)}/</loc><lastmod>${new Date(p.updatedAt).toISOString().slice(0, 10)}</lastmod></url>`).join('\n')}
</urlset>
`
  return new Response(xml, { headers: { ...SECURITY, 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } })
}

/** O espaço que quem chamou pode mudar. */
async function callerSpace(env, request, url) {
  const account = await callerAccount(env, request.headers.get('Authorization'))
  if (account.role === 'admin' && account.tenantId) {
    const readOnly = accessState(account.paidUntil, new Date()) === 'readOnly'
    // Com o acesso vencido, a página continua no ar, e dá para tirar
    if (readOnly && request.method === 'PUT') throw new UserError(403, READ_ONLY_MESSAGE)
    return account.tenantId
  }
  const space = url.searchParams.get('espaco')
  // Quem decide se o suporte está neste espaço são as regras do Firestore
  if (account.role === 'suporte' && space && await account.canRead('tenants', space, 'settings', 'pagina')) return space
  throw new UserError(403, 'Esta conta não pode mudar essa página.')
}

/** Transforma um erro de preenchimento numa resposta que o app mostra. */
function checked(clean, value) {
  try {
    return clean(value)
  } catch (err) {
    throw new UserError(400, err.message)
  }
}

async function updateTimes(env, request, url) {
  if (request.method !== 'PUT') throw new UserError(405, 'Pedido não aceito.')
  const space = await callerSpace(env, request, url)
  const body = await request.json().catch(() => null)
  const times = checked(cleanTimes, body?.horarios)
  await saveTimes(env.DB, space, times, Date.now())
  return { horarios: times.length }
}

/** Só a própria profissional conecta a agenda dela; o suporte não entra aqui. */
async function ownerSpace(env, request) {
  const account = await callerAccount(env, request.headers.get('Authorization'))
  if (account.role !== 'admin' || !account.tenantId) throw new UserError(403, 'Só a dona da conta conecta o Google Agenda.')
  const readOnly = accessState(account.paidUntil, new Date()) === 'readOnly'
  // Com o acesso vencido, dá para ver e desconectar, mas não mandar eventos nem conectar
  if (readOnly && request.method !== 'GET' && request.method !== 'DELETE') throw new UserError(403, READ_ONLY_MESSAGE)
  return account.tenantId
}

const GOOGLE_ROUTES = {
  'GET /google': (env, space) => linkState(env, space),
  'PUT /google': (env, space, body) => chooseCalendar(env, space, body),
  'DELETE /google': (env, space) => disconnect(env, space),
  'POST /google/conectar': (env, space, _body, url) => startConnect(env, space, url.origin),
  'POST /google/confirmar': (env, space, body) => confirmConnect(env, space, body),
  'GET /google/agendas': (env, space) => listCalendars(env, space),
  'POST /google/eventos': (env, space, body) => syncEvents(env, space, body),
}

async function google(env, request, url, path) {
  const route = GOOGLE_ROUTES[`${request.method} ${path}`]
  if (!route) throw new UserError(405, 'Pedido não aceito.')
  // Sem as variáveis do Google, o app esconde a opção
  if (!googleReady(env)) {
    if (path === '/google' && request.method === 'GET') return { disponivel: false }
    throw new UserError(503, 'O Google Agenda ainda não está disponível.')
  }
  const space = await ownerSpace(env, request)
  const body = request.method === 'GET' || request.method === 'DELETE' ? null : await request.json().catch(() => null)
  const result = await route(env, space, body, url)
  return path === '/google' && request.method === 'GET' ? { disponivel: true, ...result } : result
}

async function manage(env, request, url) {
  if (!['GET', 'PUT', 'DELETE'].includes(request.method)) throw new UserError(405, 'Pedido não aceito.')
  const space = await callerSpace(env, request, url)
  if (request.method === 'DELETE') await takeOffline(env.DB, space)
  if (request.method === 'PUT') {
    const body = await request.json().catch(() => null)
    const page = checked(cleanPage, body)
    const photo = typeof body.photo === 'string' ? checked(cleanPhoto, body.photo) : body.photo === null ? null : undefined
    await publish(env.DB, space, page, photo, Date.now())
  }
  // {} marca onde entra o endereço, para o app mostrar como vai ficar
  return { pagina: await pageOfSpace(env.DB, space), molde: linkTo('{}', env, url.origin) }
}

/** Para o monitor (.github/workflows/monitor.yml). Não diz o motivo da falha: ele fica no registro. */
async function health(env) {
  const headers = { 'Cache-Control': 'no-store' }
  try {
    if (!env.FIREBASE_PROJECT_ID || !env.APP_ORIGIN) throw new Error('Faltam variáveis: FIREBASE_PROJECT_ID e APP_ORIGIN')
    await env.DB.prepare('SELECT 1').first()
    return Response.json({ ok: true }, { headers })
  } catch (err) {
    console.error(`Saúde: ${err.message}`)
    return Response.json({ ok: false }, { status: 500, headers })
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const { slug, path } = target(url, env.PAGES_DOMAIN)
    if (slug === 'api' && path === '/saude' && request.method === 'GET') return health(env)
    // O Google volta numa navegação do navegador, não numa chamada do app
    if (slug === 'api' && path === '/google/volta' && googleReady(env) && env.APP_ORIGIN) {
      return finishConnect(env, url).catch(err => {
        console.error(err.message)
        return returnPage(env, 'erro')
      })
    }
    const isGoogle = path === '/google' || path.startsWith('/google/')
    const api = slug === 'api' && (path === '/pagina' || path === '/horarios' || isGoogle)
    const headers = api ? {
      'Access-Control-Allow-Origin': env.APP_ORIGIN ?? '',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE',
      'Access-Control-Max-Age': '86400',
      'Cache-Control': 'no-store',
    } : SECURITY
    if (api && request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    try {
      if (api) {
        if (!env.FIREBASE_PROJECT_ID || !env.APP_ORIGIN) throw new Error('Faltam variáveis: FIREBASE_PROJECT_ID e APP_ORIGIN')
        const handler = isGoogle ? google(env, request, url, path) : (path === '/horarios' ? updateTimes : manage)(env, request, url)
        return Response.json(await handler, { headers })
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') throw new UserError(405, 'Pedido não aceito.')
      // "sitemap.xml" não serve de endereço de página (tem ponto), então não esconde nenhuma
      if (slug === 'sitemap.xml' && path === '/') return await sitemap(env, url)
      return await visit(env, url)
    } catch (err) {
      const known = err instanceof UserError
      if (!known) console.error(err.message)
      const message = known ? err.message : 'A página não respondeu. Tente de novo daqui a pouco.'
      const init = { status: known ? err.status : 500, headers }
      return api ? Response.json({ erro: message }, init) : new Response(message, init)
    }
  },
}
