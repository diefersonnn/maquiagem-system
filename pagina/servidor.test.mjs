// O servidor das páginas com o banco imitado. O login e as regras de verdade estão em tools/pagina.test.mjs
import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { localDb } from './banco-local.mjs'
import servidor from './servidor.mjs'

const realFetch = globalThis.fetch, realError = console.error
const DAY = 86_400_000
/** users/{uid}, como o Firestore responde. O token de mentira é o próprio UID. */
let users, env
beforeEach(() => {
  env = { FIREBASE_PROJECT_ID: 'projeto-de-teste', APP_ORIGIN: 'https://app.exemplo.com.br', DB: localDb() }
  users = { ana: admin('ana'), bia: admin('bia') }
  globalThis.fetch = async url => {
    const uid = url.match(/\/documents\/users\/(\w+)$/)?.[1]
    assert.ok(uid, `não devia chamar ${url}`)
    return users[uid] ? Response.json({ fields: users[uid] }) : new Response('{}', { status: 404 })
  }
})
afterEach(() => { globalThis.fetch = realFetch; console.error = realError })

const admin = (uid, pagoAte) => ({
  role: { stringValue: 'admin' }, tenantId: { stringValue: `esp-${uid}` }, ...(pagoAte && { pagoAte: { timestampValue: new Date(pagoAte).toISOString() } }),
})
const page = { slug: 'ana', name: 'Ana Exemplo', city: '', about: '', phone: '00900000000', instagram: '', services: [{ id: 's', name: 'Noiva', price: 300 }], showTimes: false, booking: false }
const PHOTO = `/9j/${'AAAA'.repeat(10)}`

const visit = (url, init) => servidor.fetch(new Request(url.startsWith('/') ? `https://teste.workers.dev${url}` : url, init), env)
const api = async (uid, method = 'GET', body) => {
  const response = await visit('/api/pagina', { method, headers: { Authorization: `Bearer x.${btoa(JSON.stringify({ user_id: uid }))}.x` }, body: body && JSON.stringify(body) })
  return { status: response.status, ...await response.json() }
}

test('publica, visita e tira do ar', async () => {
  assert.deepEqual(await api('ana'), { status: 200, pagina: null, molde: 'https://teste.workers.dev/{}' })
  assert.equal((await visit('/ana')).status, 404)
  const saved = await api('ana', 'PUT', { ...page, photo: PHOTO })
  assert.equal(saved.status, 200)
  assert.deepEqual({ ...saved.pagina, updatedAt: 0 }, { ...page, online: true, updatedAt: 0, photo: PHOTO })

  const response = await visit('/ana'), html = await response.text()
  assert.equal(response.status, 200)
  assert.match(html, /Ana Exemplo/)
  assert.match(html, /<img src="https:\/\/teste\.workers\.dev\/ana\/foto\?v=\d+"/)
  const photo = await visit('/ana/foto')
  assert.equal(photo.headers.get('Content-Type'), 'image/jpeg')
  assert.equal(Buffer.from(await photo.arrayBuffer()).toString('base64'), PHOTO)

  assert.equal((await api('ana', 'DELETE')).pagina.online, false)
  for (const path of ['/ana', '/ana/foto']) assert.equal((await visit(path)).status, 404)
})

test('sem foto no pedido, mantém a atual; com null, tira', async () => {
  await api('ana', 'PUT', { ...page, photo: PHOTO })
  assert.equal((await api('ana', 'PUT', { ...page, name: 'Outro nome' })).pagina.photo, PHOTO)
  assert.equal((await api('ana', 'PUT', { ...page, photo: null })).pagina.photo, null)
  assert.doesNotMatch(await (await visit('/ana')).text(), /<img/)
})

test('um endereço é de um espaço só, e fica reservado mesmo fora do ar', async () => {
  await api('ana', 'PUT', page)
  await api('ana', 'DELETE')
  assert.deepEqual(await api('bia', 'PUT', page), { status: 409, erro: 'Esse endereço já está em uso. Escolha outro.' })
  await api('bia', 'PUT', { ...page, slug: 'bia' })
  assert.equal((await api('bia', 'PUT', page)).status, 409)
  assert.equal((await api('bia')).pagina.slug, 'bia')
  // Quem muda de endereço libera o antigo
  await api('ana', 'PUT', { ...page, slug: 'ana-exemplo' })
  assert.equal((await visit('/ana')).status, 404)
  assert.equal((await api('bia', 'PUT', page)).status, 200)
})

test('com o domínio, cada página tem o seu endereço', async () => {
  env.PAGES_DOMAIN = 'exemplo.com.br'
  await api('ana', 'PUT', { ...page, photo: PHOTO })
  const response = await visit('https://ana.exemplo.com.br/'), html = await response.text()
  assert.equal(response.status, 200)
  assert.match(html, /<link rel="canonical" href="https:\/\/ana\.exemplo\.com\.br\/">/)
  assert.match(html, /src="https:\/\/ana\.exemplo\.com\.br\/foto\?v=/)
  assert.equal(response.headers.get('X-Robots-Tag'), null)
  assert.equal((await visit('https://ana.exemplo.com.br/foto')).status, 200)
  assert.equal((await api('ana')).molde, 'https://{}.exemplo.com.br')
  // O endereço do app só responde no nome do servidor
  assert.equal((await visit('https://ana.exemplo.com.br/api/pagina')).status, 404)
  assert.equal((await visit('https://pagina.exemplo.com.br/api/pagina')).status, 401)
  assert.equal((await visit('https://www.exemplo.com.br/x')).headers.get('Location'), 'https://exemplo.com.br/')
  for (const url of ['https://bia.exemplo.com.br/', 'https://suporte.exemplo.com.br/', 'https://a.ana.exemplo.com.br/', 'https://ana.exemplo.com.br/outra']) {
    assert.equal((await visit(url)).status, 404, url)
  }
})

test('a página não executa nada e fica fora das buscas no endereço de teste', async () => {
  await api('ana', 'PUT', page)
  const { headers } = await visit('/ana')
  assert.match(headers.get('Content-Security-Policy'), /default-src 'none'/)
  assert.doesNotMatch(headers.get('Content-Security-Policy'), /script-src/)
  assert.equal(headers.get('X-Robots-Tag'), 'noindex')
  assert.equal(headers.get('Access-Control-Allow-Origin'), null)
})

test('preenchimento errado explica o motivo e não grava', async () => {
  for (const change of [{ slug: 'app' }, { slug: '../ana' }, { name: '' }, { phone: '1' }, { photo: 'x' }, { photo: '/9j/<svg>' }]) {
    const { status, erro } = await api('ana', 'PUT', { ...page, ...change })
    assert.equal(status, 400, JSON.stringify(change))
    assert.ok(erro)
  }
  assert.equal((await visit('/api/pagina', { method: 'PUT', headers: { Authorization: `Bearer x.${btoa('{"user_id":"ana"}')}.x` }, body: 'isto não é JSON' })).status, 400)
  assert.equal((await api('ana')).pagina, null)
})

test('acesso vencido: a página continua no ar, não muda, e dá para tirar', async () => {
  users.ana = admin('ana', Date.now() + DAY)
  await api('ana', 'PUT', page)
  users.ana = admin('ana', Date.now() - 6 * DAY)
  assert.equal((await api('ana', 'PUT', page)).status, 403)
  assert.equal((await visit('/ana')).status, 200)
  assert.equal((await api('ana', 'DELETE')).pagina.online, false)
})

test('sem login, sem espaço ou de outra função, não muda nada', async () => {
  users.cobranca = { role: { stringValue: 'cobranca' } }
  assert.equal((await visit('/api/pagina')).status, 401)
  assert.equal((await api('ninguem', 'PUT', page)).status, 403)
  assert.equal((await api('cobranca', 'PUT', page)).status, 403)
  assert.equal((await api('ana', 'POST', page)).status, 405)
  assert.equal((await visit('/ana', { method: 'POST' })).status, 405)
})

test('só o app chama pelo navegador, e um erro interno não conta o motivo', async () => {
  const options = await visit('/api/pagina', { method: 'OPTIONS', headers: { Origin: 'https://outro.exemplo.com' } })
  assert.deepEqual([options.status, options.headers.get('Access-Control-Allow-Origin')], [204, env.APP_ORIGIN])
  const errors = []
  console.error = message => errors.push(message)
  assert.equal((await visit('/ana', {}).then(() => { env.APP_ORIGIN = ''; return visit('/api/pagina') })).status, 500)
  env.DB = { prepare: () => { throw new Error('banco fora do ar') } }
  const response = await visit('/ana')
  assert.equal(response.status, 500)
  assert.equal(await response.text(), 'A página não respondeu. Tente de novo daqui a pouco.')
  assert.equal(errors.length, 2)
})

test('horários livres: só dia e hora, e só aparecem quando a página mostra', async () => {
  const put = (uid, body) => visit('/api/horarios', { method: 'PUT', headers: { Authorization: `Bearer x.${btoa(JSON.stringify({ user_id: uid }))}.x` }, body: JSON.stringify(body) })
  const hour = 3_600_000
  const iso = ms => new Date(ms - 3 * hour).toISOString().slice(0, 16) + '-03:00'
  const soon = iso(Date.now() + 3 * hour), past = iso(Date.now() - 3 * hour), far = iso(Date.now() + 30 * DAY)

  assert.equal((await put('ana', { horarios: [{ nome: 'Ana' }] })).status, 400)
  const saved = await put('ana', { horarios: [soon, past, far] })
  assert.equal(saved.status, 200)
  assert.deepEqual(await saved.json(), { horarios: 3 })

  await api('ana', 'PUT', page)
  assert.doesNotMatch(await (await visit('/ana')).text(), /Horários livres/)
  await api('ana', 'PUT', { ...page, showTimes: true })
  const html = await (await visit('/ana')).text()
  assert.match(html, /Horários livres/)
  assert.match(html, new RegExp(`>${soon.slice(11, 16)}<`))
  assert.equal((html.match(/class="t"/g) ?? []).length, 1)

  // Cada espaço só troca os próprios horários
  await put('bia', { horarios: [] })
  assert.equal((await (await visit('/ana')).text()).match(/class="t"/g)?.length, 1)
})

test('pedido de horário pela página: formulário, envio, horário some e o app responde', async () => {
  const auth = uid => ({ Authorization: `Bearer x.${btoa(JSON.stringify({ user_id: uid }))}.x` })
  const hour = 3_600_000
  const iso = ms => new Date(ms - 3 * hour).toISOString().slice(0, 16) + '-03:00'
  const a = iso(Date.now() + 5 * hour), b = iso(Date.now() + 26 * hour)
  await visit('/api/horarios', { method: 'PUT', headers: auth('ana'), body: JSON.stringify({ horarios: [a, b] }) })
  const form = (fields, ip = '1.1.1.1') => visit('/ana/marcar', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': ip }, body: new URLSearchParams(fields).toString(), redirect: 'manual',
  })
  const fields = { h: a, servico: 's', nome: 'Maria Silva', whatsapp: '(11) 98765-4321', obs: '', site: '' }

  // Sem a opção ligada, o formulário não existe
  await api('ana', 'PUT', { ...page, showTimes: true })
  assert.equal((await visit(`/ana/marcar?h=${encodeURIComponent(a)}`, { redirect: 'manual' })).status, 303)
  assert.equal((await form(fields)).status, 303)
  assert.deepEqual((await visit('/api/pedidos', { headers: auth('ana') }).then(r => r.json())).pedidos, [])

  await api('ana', 'PUT', { ...page, showTimes: true, booking: true })
  const home = await (await visit('/ana')).text()
  assert.match(home, /href="https:\/\/teste\.workers\.dev\/ana\/marcar\?h=/)
  const open = await visit(`/ana/marcar?h=${encodeURIComponent(a)}`)
  assert.equal(open.status, 200)
  assert.match(open.headers.get('Content-Security-Policy'), /form-action 'self'/)
  assert.match(await open.text(), /Pedir horário[\s\S]*name="servico" value="s"/)

  // Faltou o WhatsApp: volta com o erro e o que foi digitado
  const bad = await form({ ...fields, whatsapp: '123' })
  assert.equal(bad.status, 400)
  assert.match(await bad.text(), /Confira o WhatsApp[\s\S]*value="Maria Silva"/)

  const sent = await form(fields)
  assert.equal(sent.status, 303)
  assert.match(sent.headers.get('Location'), /\/ana\/marcar\/enviado\?h=/)
  assert.match(await (await visit(new URL(sent.headers.get('Location')).pathname + new URL(sent.headers.get('Location')).search)).text(), /Pedido enviado/)

  // O horário pedido sai da página e não aceita outro pedido
  const after = await (await visit('/ana')).text()
  assert.equal((after.match(/class="t"/g) ?? []).length, 1)
  assert.match(await (await form({ ...fields, nome: 'Outra' }, '2.2.2.2')).text(), /não está mais livre/)

  // O app vê o pedido; outro espaço não vê; apagar devolve o horário à página
  const list = await visit('/api/pedidos', { headers: auth('ana') }).then(r => r.json())
  assert.equal(list.pedidos.length, 1)
  assert.deepEqual({ ...list.pedidos[0], id: '', createdAt: 0 }, {
    id: '', at: a, serviceId: 's', serviceName: 'Noiva', price: 300, name: 'Maria Silva', phone: '11987654321', note: '', createdAt: 0,
  })
  assert.deepEqual((await visit('/api/pedidos', { headers: auth('bia') }).then(r => r.json())).pedidos, [])
  await visit(`/api/pedidos?id=${list.pedidos[0].id}`, { method: 'DELETE', headers: auth('bia') })
  assert.equal((await visit('/api/pedidos', { headers: auth('ana') }).then(r => r.json())).pedidos.length, 1)
  const gone = await visit(`/api/pedidos?id=${list.pedidos[0].id}`, { method: 'DELETE', headers: auth('ana') }).then(r => r.json())
  assert.deepEqual(gone.pedidos, [])
  assert.equal(((await (await visit('/ana')).text()).match(/class="t"/g) ?? []).length, 2)
})

test('pedido de horário: limite por aparelho', async () => {
  const auth = { Authorization: `Bearer x.${btoa(JSON.stringify({ user_id: 'ana' }))}.x` }
  const hour = 3_600_000
  const times = Array.from({ length: 7 }, (_, i) => new Date(Date.now() + (5 + i) * hour - 3 * hour).toISOString().slice(0, 16) + '-03:00')
  await visit('/api/horarios', { method: 'PUT', headers: auth, body: JSON.stringify({ horarios: times }) })
  await api('ana', 'PUT', { ...page, showTimes: true, booking: true })
  const statuses = []
  for (const h of times) {
    const response = await visit('/ana/marcar', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': '9.9.9.9' }, redirect: 'manual',
      body: new URLSearchParams({ h, servico: 's', nome: 'Robô', whatsapp: '11987654321' }).toString(),
    })
    statuses.push(response.status)
  }
  assert.deepEqual(statuses, [303, 303, 303, 303, 303, 429, 429])
})
