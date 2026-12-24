/**
 * Atendimentos do Blush no Google Agenda, num sentido só: o que ela marca no Blush entra na agenda
 * do Google que escolher (a dela ou a compartilhada da clínica). O Blush nunca lê os eventos do Google.
 *
 *   POST   /api/google/conectar   endereço do Google para ela autorizar
 *   GET    /api/google/volta      o Google volta aqui, na janela que abriu por cima do app; o acesso
 *                                 fica guardado à espera de confirmação e a página manda voltar ao Blush
 *   POST   /api/google/confirmar  o app confirma, com o login dela, que a autorização é deste espaço
 *   GET    /api/google            conectado ou não, com qual conta, em qual agenda e o que aparece
 *   PUT    /api/google            escolhe a agenda e o que aparece no evento
 *   GET    /api/google/agendas    agendas em que a conta pode criar eventos
 *   POST   /api/google/eventos    cria, atualiza e apaga eventos (até MAX_EVENTS por pedido)
 *   DELETE /api/google            desconecta e devolve o acesso ao Google
 *
 * O acesso do Google (refresh token) fica cifrado no banco com a GOOGLE_TOKEN_KEY. Variáveis no painel
 * da Cloudflare: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET e GOOGLE_TOKEN_KEY (32 bytes em base64).
 */
import { UserError } from '../cobranca/erro.mjs'
import { deleteGoogleLink, googleLinkOf, savePendingGoogle, takePendingGoogle, saveGoogleLink } from './banco.mjs'

export const GOOGLE_VARS = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_TOKEN_KEY']

/** Só os eventos e a lista de agendas; e-mail para mostrar com qual conta conectou. */
const SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
]

/**
 * Cada pedido no plano grátis da Cloudflare pode fazer até 50 chamadas para fora. Cada evento usa
 * até duas (atualizar e, se não existir, criar), mais a renovação do acesso.
 */
export const MAX_EVENTS = 20

/** Autorização à espera de o app confirmar. */
const PENDING_MINUTES = 10

/** 'nome': "Ana Souza · Noiva"; 'servico': só "Noiva", para as colegas não verem o nome das clientes. */
const SHOW = ['nome', 'servico']
/** Minutos antes do atendimento em que o Google Agenda avisa. null: o padrão da agenda da pessoa. */
export const REMINDERS = [15, 30, 60, 120, 1440]

const oauthUrl = env => env.GOOGLE_OAUTH_URL ?? 'https://oauth2.googleapis.com'
const calendarUrl = env => env.GOOGLE_CALENDAR_URL ?? 'https://www.googleapis.com/calendar/v3'
const accountsUrl = env => env.GOOGLE_ACCOUNTS_URL ?? 'https://accounts.google.com'

export const googleReady = env => GOOGLE_VARS.every(name => env[name]?.trim())

/** Endereço de volta, no próprio servidor. Precisa estar cadastrado no cliente OAuth do Google. */
const returnUrl = origin => `${origin}/api/google/volta`

// Cifra do acesso guardado (AES-GCM). O começo do texto é o vetor de 12 bytes.
async function cipherKey(env) {
  const raw = Uint8Array.fromBase64(env.GOOGLE_TOKEN_KEY)
  if (raw.length !== 32) throw new Error('A GOOGLE_TOKEN_KEY precisa ter 32 bytes em base64')
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cipherKey(env), new TextEncoder().encode(text)))
  const out = new Uint8Array(12 + data.length)
  out.set(iv)
  out.set(data, 12)
  return out.toBase64()
}

export async function unseal(env, sealed) {
  const bytes = Uint8Array.fromBase64(sealed)
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await cipherKey(env), bytes.slice(12))
  return new TextDecoder().decode(plain)
}

/** Id do evento no Google: só 0-9 e a-v são aceitos, então vira hexadecimal. Fixo por atendimento. */
export function eventId(appointmentId) {
  return `blush${[...new TextEncoder().encode(appointmentId)].map(b => b.toString(16).padStart(2, '0')).join('')}`
}

/** E-mail da conta Google, do id_token que o próprio Google devolveu na troca do código. */
function tokenEmail(idToken) {
  try {
    const payload = idToken.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')
    return JSON.parse(atob(payload)).email ?? ''
  } catch {
    return ''
  }
}

async function googleJson(response, what) {
  if (response.ok) return response.status === 204 ? null : response.json()
  const detail = await response.text().catch(() => '')
  throw new Error(`Google: ${what} respondeu ${response.status} ${detail.slice(0, 200)}`)
}

/** Renova o acesso de uma hora. Se ela tirou a permissão no Google, a conexão some. */
async function accessToken(env, space, link) {
  const response = await fetch(`${oauthUrl(env)}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: await unseal(env, link.refresh),
      grant_type: 'refresh_token',
    }),
  })
  if (response.status === 400 || response.status === 401) {
    const { error } = await response.json().catch(() => ({}))
    if (error === 'invalid_grant') {
      await deleteGoogleLink(env.DB, space)
      throw new UserError(409, 'O Google Agenda foi desconectado. Conecte de novo em Ajustes.')
    }
  }
  return (await googleJson(response, 'a renovação do acesso')).access_token
}

async function linked(env, space) {
  const link = await googleLinkOf(env.DB, space)
  if (!link) throw new UserError(409, 'O Google Agenda não está conectado.')
  return link
}

/** Endereço do Google para ela autorizar. O retorno leva o id da autorização guardada. */
export async function startConnect(env, space, origin) {
  const state = crypto.randomUUID()
  await savePendingGoogle(env.DB, { id: state, space, email: '', refresh: '', createdAt: Date.now() })
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: returnUrl(origin),
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    // Sem isto, o Google não manda o refresh token numa segunda conexão
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  })
  // O app guarda a ligação e confirma quando ela volta: no iPhone, com o Blush na tela inicial, o Google
  // abre numa janela por cima, sem o login do app, e a volta não chega ao app.
  return { url: `${accountsUrl(env)}/o/oauth2/v2/auth?${params}`, ligacao: state }
}

/** Autorização pronta, à espera de o app confirmar. */
const readyId = state => `ok:${state}`

/** Por que a volta do Google não conectou. */
const RETURN_MESSAGES = {
  conectado: 'Pronto! Volte ao Blush para terminar. Pode fechar esta janela.',
  expirou: 'A conexão demorou demais. Volte ao Blush e tente de novo.',
  recusado: 'A conexão foi cancelada no Google. Volte ao Blush para tentar de novo.',
  'sem-permissao': 'Para conectar, marque no Google a permissão de ver e editar eventos. Volte ao Blush e tente de novo.',
  erro: 'O Google não respondeu. Volte ao Blush e tente de novo daqui a pouco.',
}

const escapeHtml = value => value.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

/** Página curta na janela do Google, com o caminho de volta ao app. */
export function returnPage(env, reason) {
  const message = RETURN_MESSAGES[reason] ?? RETURN_MESSAGES.erro
  const back = new URL('/settings?tab=google', env.APP_ORIGIN).toString()
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Google Agenda · Blush</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#faf5f6;color:#2a1a20}
main{max-width:22rem;padding:2rem 1.5rem;text-align:center}h1{font-size:1.25rem;margin:0 0 .75rem}p{font-size:1rem;line-height:1.5;margin:0 0 1.5rem}
a{display:inline-block;background:#b5135c;color:#fff;text-decoration:none;padding:.85rem 1.5rem;border-radius:999px;font-weight:600}</style>
</head><body><main><h1>Google Agenda</h1><p>${escapeHtml(message)}</p><a href="${escapeHtml(back)}">Voltar ao Blush</a></main></body></html>`
  return new Response(html, {
    status: reason === 'conectado' ? 200 : 400,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      'X-Robots-Tag': 'noindex',
    },
  })
}

/**
 * O Google volta aqui com o código. Guarda o acesso como pendente, e o app, que guardou a ligação ao
 * abrir o Google, confirma com o login dela: só o espaço que pediu a conexão consegue confirmar.
 */
export async function finishConnect(env, url) {
  const fail = reason => returnPage(env, reason)
  const state = url.searchParams.get('state') ?? ''
  const code = url.searchParams.get('code')
  const pending = state && await takePendingGoogle(env.DB, state, Date.now() - PENDING_MINUTES * 60_000)
  if (!pending) return fail('expirou')
  if (!code) return fail('recusado')
  const granted = (url.searchParams.get('scope') ?? '').split(' ')
  if (!granted.includes('https://www.googleapis.com/auth/calendar.events')) return fail('sem-permissao')

  const response = await fetch(`${oauthUrl(env)}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: returnUrl(url.origin),
      grant_type: 'authorization_code',
    }),
  })
  if (!response.ok) {
    console.error(`Google: a troca do código respondeu ${response.status}`)
    return fail('erro')
  }
  const tokens = await response.json()
  if (!tokens.refresh_token) return fail('erro')
  await savePendingGoogle(env.DB, {
    id: readyId(state), space: pending.space, email: tokenEmail(tokens.id_token ?? ''),
    refresh: await seal(env, tokens.refresh_token), createdAt: Date.now(),
  })
  return returnPage(env, 'conectado')
}

/**
 * O app confirma que a autorização é deste espaço. A agenda começa na principal da conta.
 * Enquanto ela não terminou no Google, responde que ainda está esperando.
 */
export async function confirmConnect(env, space, body) {
  const state = typeof body?.ligacao === 'string' && /^[0-9a-f-]{36}$/.test(body.ligacao) ? body.ligacao : ''
  if (!state) throw new UserError(400, 'A conexão com o Google expirou. Tente de novo.')
  const pending = await takePendingGoogle(env.DB, readyId(state), Date.now() - PENDING_MINUTES * 60_000)
  if (!pending) return { aguardando: true }
  if (pending.space !== space) throw new UserError(403, 'Esta autorização do Google é de outra conta.')
  const previous = await googleLinkOf(env.DB, space)
  await saveGoogleLink(env.DB, space, {
    email: pending.email,
    refresh: pending.refresh,
    calendar: previous?.calendar ?? 'primary',
    calendarName: previous?.calendarName ?? '',
    show: previous?.show ?? 'nome',
    reminder: previous?.reminder ?? null,
  })
  return linkState(env, space)
}

export async function linkState(env, space) {
  const link = await googleLinkOf(env.DB, space)
  return {
    conectado: !!link,
    email: link?.email ?? '',
    agenda: link?.calendar ?? '',
    nomeAgenda: link?.calendarName ?? '',
    mostrar: link?.show ?? 'nome',
    lembrete: link?.reminder ?? null,
  }
}

/** Agendas em que a conta pode criar eventos, com a principal primeiro. */
export async function listCalendars(env, space) {
  const link = await linked(env, space)
  const token = await accessToken(env, space, link)
  const response = await fetch(`${calendarUrl(env)}/users/me/calendarList?minAccessRole=writer&maxResults=250`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const { items = [] } = await googleJson(response, 'a lista de agendas')
  return {
    agendas: items
      .map(c => ({ id: c.primary ? 'primary' : c.id, nome: c.summaryOverride || c.summary || c.id, principal: !!c.primary }))
      .sort((a, b) => Number(b.principal) - Number(a.principal) || a.nome.localeCompare(b.nome, 'pt-BR')),
  }
}

export async function chooseCalendar(env, space, body) {
  const link = await linked(env, space)
  const calendar = typeof body?.agenda === 'string' ? body.agenda.trim() : ''
  const show = SHOW.includes(body?.mostrar) ? body.mostrar : null
  if (!calendar || calendar.length > 300 || !show) throw new UserError(400, 'Escolha a agenda e o que aparece no evento.')
  const name = typeof body.nomeAgenda === 'string' ? body.nomeAgenda.trim().slice(0, 120) : ''
  // Sem o campo (app antigo), o lembrete fica como estava
  const reminder = body.lembrete === undefined ? link.reminder ?? null : cleanReminder(body.lembrete)
  if (reminder === undefined) throw new UserError(400, 'Escolha quando o Google deve avisar.')
  await saveGoogleLink(env.DB, space, { ...link, calendar, calendarName: name, show, reminder })
  return linkState(env, space)
}

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

/** Confere um atendimento vindo do app. Devolve null se não der para usar. */
export function cleanEvent(raw) {
  const id = text(raw?.id, 200)
  const start = new Date(raw?.inicio)
  const minutes = Number(raw?.minutos)
  if (!/^[A-Za-z0-9_-]+$/.test(id) || Number.isNaN(start.getTime())) return null
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 24 * 60) return null
  return { id, start, minutes, client: text(raw.cliente, 120), service: text(raw.servico, 120) }
}

/** null (padrão da agenda), um dos REMINDERS, ou undefined se veio outra coisa. */
export function cleanReminder(value) {
  if (value === null) return null
  return REMINDERS.includes(value) ? value : undefined
}

/** O evento como vai para o Google. Telefone, valores e anotações nunca vão. */
export function googleEvent(event, show, reminder = null) {
  const title = show === 'nome' && event.client
    ? `${event.client} · ${event.service || 'Atendimento'}`
    : event.service || 'Atendimento'
  return {
    summary: title,
    description: 'Marcado no Blush. Para mudar, remarque ou cancele no app.',
    start: { dateTime: event.start.toISOString() },
    end: { dateTime: new Date(event.start.getTime() + event.minutes * 60_000).toISOString() },
    status: 'confirmed',
    source: { title: 'Blush', url: 'https://meubrush.com.br' },
    // Aviso no celular pelo próprio Google Agenda (notificação), sem depender da configuração da agenda
    reminders: reminder === null
      ? { useDefault: true }
      : { useDefault: false, overrides: [{ method: 'popup', minutes: reminder }] },
  }
}

/**
 * Põe, atualiza ou apaga. body: { eventos: [{ id, inicio, minutos, cliente, servico }], apagar: [id] }.
 * Devolve quantos foram e quais falharam, para o app tentar de novo depois.
 */
export async function syncEvents(env, space, body) {
  const events = Array.isArray(body?.eventos) ? body.eventos : []
  const removals = Array.isArray(body?.apagar) ? body.apagar.filter(id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(id)) : []
  if (events.length + removals.length > MAX_EVENTS) throw new UserError(400, `Mande até ${MAX_EVENTS} atendimentos por vez.`)
  const cleaned = events.map(cleanEvent)
  if (cleaned.some(e => e === null)) throw new UserError(400, 'Algum atendimento veio incompleto.')

  const link = await linked(env, space)
  const token = await accessToken(env, space, link)
  const base = `${calendarUrl(env)}/calendars/${encodeURIComponent(link.calendar)}/events`
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  const failed = []
  let sent = 0, removed = 0

  for (const event of cleaned) {
    const id = eventId(event.id)
    const payload = googleEvent(event, link.show, link.reminder ?? null)
    // Atualizar primeiro: se já existe (até cancelado antes), volta a valer com os dados novos
    let response = await fetch(`${base}/${id}?sendUpdates=none`, { method: 'PUT', headers, body: JSON.stringify(payload) })
    if (response.status === 404) {
      response = await fetch(`${base}?sendUpdates=none`, { method: 'POST', headers, body: JSON.stringify({ ...payload, id }) })
    }
    if (response.ok) sent++
    else {
      console.error(`Google: o evento respondeu ${response.status}`)
      failed.push(event.id)
    }
  }
  for (const appointmentId of removals) {
    const response = await fetch(`${base}/${eventId(appointmentId)}?sendUpdates=none`, { method: 'DELETE', headers })
    // Já apagado no Google também conta como feito
    if (response.ok || response.status === 404 || response.status === 410) removed++
    else {
      console.error(`Google: apagar o evento respondeu ${response.status}`)
      failed.push(appointmentId)
    }
  }
  return { enviados: sent, apagados: removed, falharam: failed }
}

/** Desconecta e devolve o acesso ao Google. Os eventos já criados continuam na agenda. */
export async function disconnect(env, space) {
  const link = await googleLinkOf(env.DB, space)
  if (link) {
    const token = await unseal(env, link.refresh).catch(() => '')
    if (token) {
      await fetch(`${oauthUrl(env)}/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token }),
      }).catch(() => null)
    }
    await deleteGoogleLink(env.DB, space)
  }
  return linkState(env, space)
}
