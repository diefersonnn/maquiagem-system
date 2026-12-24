// Google Agenda no servidor das páginas, com o banco, o Firestore e o Google imitados.
import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { localDb } from './banco-local.mjs'
import { cleanEvent, eventId, googleEvent, MAX_EVENTS, seal, unseal } from './google.mjs'
import servidor from './servidor.mjs'

const realFetch = globalThis.fetch, realError = console.error
const DAY = 86_400_000
const KEY = new Uint8Array(32).fill(7).toBase64()

let users, env, calls, google
beforeEach(() => {
  env = {
    FIREBASE_PROJECT_ID: 'projeto-de-teste', APP_ORIGIN: 'https://app.exemplo.com.br', DB: localDb(),
    GOOGLE_CLIENT_ID: 'cliente', GOOGLE_CLIENT_SECRET: 'segredo', GOOGLE_TOKEN_KEY: KEY,
  }
  users = { ana: admin('ana'), bia: admin('bia'), sup: { role: { stringValue: 'suporte' } } }
  calls = []
  // Eventos do Google, por agenda e id; refresh que o Google ainda aceita
  google = { events: new Map(), validRefresh: new Set(['refresh-ana', 'refresh-bia']), revoked: [] }
  console.error = () => {}
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url)
    const method = init.method ?? 'GET'
    calls.push(`${method} ${url.host}${url.pathname}`)
    const uid = url.pathname.match(/\/documents\/users\/(\w+)$/)?.[1]
    if (uid) return users[uid] ? Response.json({ fields: users[uid] }) : new Response('{}', { status: 404 })
    if (url.host === 'oauth2.googleapis.com') {
      const form = new URLSearchParams(init.body)
      if (url.pathname === '/revoke') { google.revoked.push(form.get('token')); return new Response('') }
      if (form.get('grant_type') === 'authorization_code') {
        const who = form.get('code').replace('codigo-', '')
        const idToken = `x.${btoa(JSON.stringify({ email: `${who}@gmail.com` }))}.x`
        return Response.json({ access_token: `acesso-${who}`, refresh_token: `refresh-${who}`, id_token: idToken })
      }
      const refresh = form.get('refresh_token')
      if (!google.validRefresh.has(refresh)) return Response.json({ error: 'invalid_grant' }, { status: 400 })
      return Response.json({ access_token: refresh.replace('refresh', 'acesso') })
    }
    if (url.host === 'www.googleapis.com') {
      if (url.pathname.endsWith('/calendarList')) {
        return Response.json({ items: [
          { id: 'clinica@group.calendar.google.com', summary: 'Clínica Exemplo' },
          { id: 'ana@gmail.com', summary: 'ana@gmail.com', primary: true },
        ] })
      }
      const [, calendar, id] = url.pathname.match(/\/calendars\/([^/]+)\/events(?:\/(\w+))?$/)
      const key = `${decodeURIComponent(calendar)}/${id}`
      if (method === 'PUT') {
        if (!google.events.has(key)) return new Response('', { status: 404 })
        google.events.set(key, JSON.parse(init.body))
        return Response.json({})
      }
      if (method === 'POST') {
        const body = JSON.parse(init.body)
        google.events.set(`${decodeURIComponent(calendar)}/${body.id}`, body)
        return Response.json(body)
      }
      if (method === 'DELETE') return new Response(null, { status: google.events.delete(key) ? 204 : 410 })
    }
    throw new Error(`não devia chamar ${url}`)
  }
})
afterEach(() => { globalThis.fetch = realFetch; console.error = realError })

const admin = (uid, pagoAte) => ({
  role: { stringValue: 'admin' }, tenantId: { stringValue: `esp-${uid}` }, ...(pagoAte && { pagoAte: { timestampValue: new Date(pagoAte).toISOString() } }),
})
const visit = (url, init) => servidor.fetch(new Request(`https://pagina.workers.dev${url}`, init), env)
const api = async (uid, method, path, body) => {
  const response = await visit(`/api${path}`, {
    method, headers: { Authorization: `Bearer x.${btoa(JSON.stringify({ user_id: uid }))}.x` }, body: body && JSON.stringify(body),
  })
  return { status: response.status, ...await response.json() }
}

/** Conecta como faria o app: pede o endereço, guarda a ligação, e o Google volta numa outra janela. */
async function connect(uid) {
  const { url, ligacao } = await api(uid, 'POST', '/google/conectar')
  const state = new URL(url).searchParams.get('state')
  const back = await visit(`/api/google/volta?state=${state}&code=codigo-${uid}&scope=${encodeURIComponent('email https://www.googleapis.com/auth/calendar.events')}`)
  return { back, ligacao, state }
}

const appointment = (id, day = 3) => ({ id, inicio: new Date(Date.now() + day * DAY).toISOString(), minutos: 90, cliente: 'Ana Souza', servico: 'Noiva' })

test('sem as variáveis do Google, a opção fica escondida', async () => {
  delete env.GOOGLE_CLIENT_SECRET
  assert.deepEqual(await api('ana', 'GET', '/google'), { status: 200, disponivel: false })
  assert.equal((await api('ana', 'POST', '/google/conectar')).status, 503)
})

test('conecta, confirma e guarda o acesso cifrado', async () => {
  assert.deepEqual(await api('ana', 'GET', '/google'), { status: 200, disponivel: true, conectado: false, email: '', agenda: '', nomeAgenda: '', mostrar: 'nome', lembrete: null })
  const { url } = await api('ana', 'POST', '/google/conectar')
  const auth = new URL(url)
  assert.equal(auth.host, 'accounts.google.com')
  assert.equal(auth.searchParams.get('redirect_uri'), 'https://pagina.workers.dev/api/google/volta')
  assert.equal(auth.searchParams.get('access_type'), 'offline')
  assert.match(auth.searchParams.get('scope'), /calendar\.events/)

  const { back, ligacao, state: sent } = await connect('ana')
  assert.equal(ligacao, sent)
  // A janela do Google mostra uma página curta, com o caminho de volta ao app
  assert.equal(back.status, 200)
  assert.match(back.headers.get('Content-Type'), /text\/html/)
  assert.match(back.headers.get('Content-Security-Policy'), /default-src 'none'/)
  const page = await back.text()
  assert.match(page, /Volte ao Blush/)
  assert.match(page, /href="https:\/\/app\.exemplo\.com\.br\/settings\?tab=google"/)
  // Antes de o app confirmar, nada está conectado
  assert.equal((await api('ana', 'GET', '/google')).conectado, false)

  const state = await api('ana', 'POST', '/google/confirmar', { ligacao })
  assert.deepEqual(state, { status: 200, conectado: true, email: 'ana@gmail.com', agenda: 'primary', nomeAgenda: '', mostrar: 'nome', lembrete: null })
  const row = await env.DB.prepare('SELECT refresh FROM google_links WHERE space = ?').bind('esp-ana').first()
  assert.doesNotMatch(row.refresh, /refresh-ana/)
  assert.equal(await unseal(env, row.refresh), 'refresh-ana')
  // A confirmação vale uma vez só
  assert.deepEqual(await api('ana', 'POST', '/google/confirmar', { ligacao }), { status: 200, aguardando: true })
})

test('enquanto ela não terminou no Google, o app continua esperando', async () => {
  const { ligacao } = await api('ana', 'POST', '/google/conectar')
  assert.deepEqual(await api('ana', 'POST', '/google/confirmar', { ligacao }), { status: 200, aguardando: true })
  assert.equal((await api('ana', 'POST', '/google/confirmar', { ligacao: 'qualquer-coisa' })).status, 400)
  assert.equal((await api('ana', 'GET', '/google')).conectado, false)
})

test('ninguém liga a própria agenda ao espaço de outra pessoa', async () => {
  const { ligacao } = await connect('bia')
  assert.equal((await api('ana', 'POST', '/google/confirmar', { ligacao })).status, 403)
  assert.equal((await api('ana', 'GET', '/google')).conectado, false)
})

test('volta do Google sem autorização, expirada ou sem a permissão da agenda', async () => {
  const page = async query => {
    const response = await visit(`/api/google/volta?${query}`)
    assert.equal(response.status, 400)
    return response.text()
  }
  assert.match(await page('state=inexistente&code=x'), /demorou demais/)
  const { url } = await api('ana', 'POST', '/google/conectar')
  const state = new URL(url).searchParams.get('state')
  assert.match(await page(`state=${state}&error=access_denied`), /cancelada no Google/)
  const again = new URL((await api('ana', 'POST', '/google/conectar')).url).searchParams.get('state')
  assert.match(await page(`state=${again}&code=codigo-ana&scope=email`), /permissão de ver e editar/)
})

test('lista as agendas, com a principal primeiro, e escolhe a da clínica', async () => {
  await api('ana', 'POST', '/google/confirmar', { ligacao: (await connect('ana')).ligacao })
  const { agendas } = await api('ana', 'GET', '/google/agendas')
  assert.deepEqual(agendas.map(a => a.id), ['primary', 'clinica@group.calendar.google.com'])
  const chosen = await api('ana', 'PUT', '/google', { agenda: 'clinica@group.calendar.google.com', nomeAgenda: 'Clínica Exemplo', mostrar: 'servico' })
  assert.equal(chosen.agenda, 'clinica@group.calendar.google.com')
  assert.equal(chosen.mostrar, 'servico')
  assert.equal((await api('ana', 'PUT', '/google', { agenda: 'x', mostrar: 'tudo' })).status, 400)
})

test('cria, atualiza sem duplicar e apaga eventos', async () => {
  await api('ana', 'POST', '/google/confirmar', { ligacao: (await connect('ana')).ligacao })
  await api('ana', 'PUT', '/google', { agenda: 'clinica@group.calendar.google.com', mostrar: 'nome' })
  const key = `clinica@group.calendar.google.com/${eventId('apt1')}`

  assert.deepEqual(await api('ana', 'POST', '/google/eventos', { eventos: [appointment('apt1')] }), { status: 200, enviados: 1, apagados: 0, falharam: [] })
  assert.equal(google.events.get(key).summary, 'Ana Souza · Noiva')
  await api('ana', 'POST', '/google/eventos', { eventos: [{ ...appointment('apt1', 5), servico: 'Social' }] })
  assert.equal(google.events.size, 1)
  assert.equal(google.events.get(key).summary, 'Ana Souza · Social')

  // Só o serviço: as colegas não veem o nome da cliente
  await api('ana', 'PUT', '/google', { agenda: 'clinica@group.calendar.google.com', mostrar: 'servico' })
  await api('ana', 'POST', '/google/eventos', { eventos: [appointment('apt1')] })
  assert.equal(google.events.get(key).summary, 'Noiva')

  assert.deepEqual(await api('ana', 'POST', '/google/eventos', { apagar: ['apt1', 'apt-que-nao-existe'] }), { status: 200, enviados: 0, apagados: 2, falharam: [] })
  assert.equal(google.events.size, 0)
})

test('lembrete: o Google avisa X minutos antes, ou segue o padrão da agenda', async () => {
  await api('ana', 'POST', '/google/confirmar', { ligacao: (await connect('ana')).ligacao })
  const key = `primary/${eventId('apt1')}`
  await api('ana', 'POST', '/google/eventos', { eventos: [appointment('apt1')] })
  assert.deepEqual(google.events.get(key).reminders, { useDefault: true })

  const chosen = await api('ana', 'PUT', '/google', { agenda: 'primary', mostrar: 'nome', lembrete: 60 })
  assert.equal(chosen.lembrete, 60)
  await api('ana', 'POST', '/google/eventos', { eventos: [appointment('apt1')] })
  assert.deepEqual(google.events.get(key).reminders, { useDefault: false, overrides: [{ method: 'popup', minutes: 60 }] })

  // App antigo, sem o campo: o lembrete fica como estava
  assert.equal((await api('ana', 'PUT', '/google', { agenda: 'primary', mostrar: 'servico' })).lembrete, 60)
  // Outro valor, não
  assert.equal((await api('ana', 'PUT', '/google', { agenda: 'primary', mostrar: 'nome', lembrete: 7 })).status, 400)
  assert.equal((await api('ana', 'PUT', '/google', { agenda: 'primary', mostrar: 'nome', lembrete: null })).lembrete, null)
  // Conectar de novo mantém a escolha
  await api('ana', 'PUT', '/google', { agenda: 'primary', mostrar: 'nome', lembrete: 30 })
  assert.equal((await api('ana', 'POST', '/google/confirmar', { ligacao: (await connect('ana')).ligacao })).lembrete, 30)
})

test('pedido grande demais ou incompleto não chega ao Google', async () => {
  await api('ana', 'POST', '/google/confirmar', { ligacao: (await connect('ana')).ligacao })
  const many = Array.from({ length: MAX_EVENTS + 1 }, (_, i) => appointment(`a${i}`))
  assert.equal((await api('ana', 'POST', '/google/eventos', { eventos: many })).status, 400)
  assert.equal((await api('ana', 'POST', '/google/eventos', { eventos: [{ ...appointment('a'), minutos: 0 }] })).status, 400)
  assert.equal((await api('ana', 'POST', '/google/eventos', { eventos: [{ ...appointment('../x') }] })).status, 400)
  assert.equal(google.events.size, 0)
})

test('se ela tirou a permissão no Google, a conexão some e o app avisa', async () => {
  await api('ana', 'POST', '/google/confirmar', { ligacao: (await connect('ana')).ligacao })
  google.validRefresh.delete('refresh-ana')
  const result = await api('ana', 'POST', '/google/eventos', { eventos: [appointment('apt1')] })
  assert.equal(result.status, 409)
  assert.match(result.erro, /Conecte de novo/)
  assert.equal((await api('ana', 'GET', '/google')).conectado, false)
})

test('desconectar devolve o acesso ao Google e apaga o guardado', async () => {
  await api('ana', 'POST', '/google/confirmar', { ligacao: (await connect('ana')).ligacao })
  assert.equal((await api('ana', 'DELETE', '/google')).conectado, false)
  assert.deepEqual(google.revoked, ['refresh-ana'])
  assert.equal(await env.DB.prepare('SELECT * FROM google_links').first(), null)
})

test('suporte não conecta; acesso vencido vê e desconecta, mas não manda eventos', async () => {
  assert.equal((await api('sup', 'GET', '/google')).status, 403)
  await api('ana', 'POST', '/google/confirmar', { ligacao: (await connect('ana')).ligacao })
  users.ana = admin('ana', Date.now() - 6 * DAY)
  assert.equal((await api('ana', 'GET', '/google')).conectado, true)
  assert.equal((await api('ana', 'POST', '/google/eventos', { eventos: [appointment('apt1')] })).status, 403)
  assert.equal((await api('ana', 'POST', '/google/conectar')).status, 403)
  assert.equal((await api('ana', 'DELETE', '/google')).conectado, false)
})

test('o app pode chamar com POST pelo navegador', async () => {
  const response = await visit('/api/google/eventos', { method: 'OPTIONS' })
  assert.equal(response.status, 204)
  assert.match(response.headers.get('Access-Control-Allow-Methods'), /POST/)
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://app.exemplo.com.br')
})

test('id do evento só com os caracteres que o Google aceita, e fixo por atendimento', () => {
  assert.match(eventId('AbC_9-z'), /^[0-9a-v]{5,1024}$/)
  assert.equal(eventId('apt1'), eventId('apt1'))
  assert.notEqual(eventId('apt1'), eventId('apt2'))
})

test('o evento não leva telefone, valor nem anotações', () => {
  const event = cleanEvent({ ...appointment('apt1'), telefone: '00900000000', valor: 300, anotacoes: 'alergia' })
  const sent = JSON.stringify(googleEvent(event, 'nome'))
  for (const secret of ['00900000000', '300', 'alergia']) assert.ok(!sent.includes(secret), secret)
  assert.equal(googleEvent({ ...event, client: '' }, 'nome').summary, 'Noiva')
})

test('a cifra não abre com outra chave', async () => {
  const sealed = await seal(env, 'segredo')
  assert.notEqual(sealed, await seal(env, 'segredo'))
  await assert.rejects(unseal({ GOOGLE_TOKEN_KEY: new Uint8Array(32).fill(1).toBase64() }, sealed))
})
