// Avisos no celular: a cifra confere com a norma (o teste faz o papel do aparelho e decifra), e o servidor
// inscreve, conta, avisa às 9h uma vez por dia e avisa quando chega um pedido pela página.
import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { localDb } from './banco-local.mjs'
import { b64url, encrypt, fromB64url, REMINDERS_PER_RUN } from './push.mjs'
import servidor from './servidor.mjs'

const realFetch = globalThis.fetch, realError = console.error, realLog = console.log
const text = new TextEncoder()
let env, users, pushed, gone, waiting
const ctx = { waitUntil: p => waiting.push(p) }
const settle = async () => { while (waiting.length) await waiting.shift() }

const admin = uid => ({ role: { stringValue: 'admin' }, tenantId: { stringValue: `esp-${uid}` } })
beforeEach(() => {
  env = { FIREBASE_PROJECT_ID: 'projeto-de-teste', APP_ORIGIN: 'https://app.exemplo.com.br', DB: localDb() }
  users = { ana: admin('ana'), bia: admin('bia'), sup: { role: { stringValue: 'suporte' } } }
  pushed = []
  gone = new Set()
  waiting = []
  console.log = () => {}
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('https://fcm.googleapis.com/')) {
      pushed.push({ url: String(url), headers: init.headers, body: init.body })
      return new Response(null, { status: gone.has(String(url)) ? 410 : 201 })
    }
    const uid = String(url).match(/\/documents\/users\/(\w+)$/)?.[1]
    assert.ok(uid, `não devia chamar ${url}`)
    return users[uid] ? Response.json({ fields: users[uid] }) : new Response('{}', { status: 404 })
  }
})
afterEach(() => { globalThis.fetch = realFetch; console.error = realError; console.log = realLog })

const visit = (url, init) => servidor.fetch(new Request(`https://teste.workers.dev${url}`, init), env, ctx)
const auth = uid => ({ Authorization: `Bearer x.${btoa(JSON.stringify({ user_id: uid }))}.x` })
const call = (uid, method, body, query = '') =>
  visit(`/api/avisos${query}`, { method, headers: auth(uid), body: body && JSON.stringify(body) }).then(async r => ({ status: r.status, ...await r.json() }))

async function hkdf(salt, secret, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}

/** Um aparelho de mentira: as chaves que o navegador criaria. */
async function device(name) {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const secret = crypto.getRandomValues(new Uint8Array(16))
  return {
    pair, publicRaw, secret,
    inscricao: { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: b64url(publicRaw), auth: b64url(secret) } },
  }
}

/** O que o navegador faz ao receber: tira a cifra (RFC 8291) e lê o aviso. */
async function read(dev, body) {
  const salt = body.slice(0, 16)
  assert.equal(new DataView(body.buffer, body.byteOffset).getUint32(16), 4096)
  const keyLength = body[20]
  const senderRaw = body.slice(21, 21 + keyLength)
  const sender = await crypto.subtle.importKey('raw', senderRaw, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: sender }, dev.pair.privateKey, 256))
  const info = new Uint8Array([...text.encode('WebPush: info\0'), ...dev.publicRaw, ...senderRaw])
  const ikm = await hkdf(dev.secret, shared, info, 32)
  const cek = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, text.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt'])
  const nonce = await hkdf(salt, ikm, text.encode('Content-Encoding: nonce\0'), 12)
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, cek, body.slice(21 + keyLength)))
  assert.equal(plain.at(-1), 2)
  return JSON.parse(new TextDecoder().decode(plain.slice(0, -1)))
}

/** Confere a assinatura do servidor (RFC 8292) com a chave pública que o app recebeu. */
async function checkVapid(header, publicKey, endpoint) {
  const [, token, key] = header.match(/^vapid t=([^,]+), k=(.+)$/)
  assert.equal(key, publicKey)
  const [head, payload, signature] = token.split('.')
  const verifier = await crypto.subtle.importKey('raw', fromB64url(publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifier, fromB64url(signature), text.encode(`${head}.${payload}`)))
  const claims = JSON.parse(new TextDecoder().decode(fromB64url(payload)))
  assert.equal(claims.aud, new URL(endpoint).origin)
  assert.equal(claims.sub, env.APP_ORIGIN)
  assert.ok(claims.exp * 1000 > Date.now() && claims.exp * 1000 <= Date.now() + 24 * 3_600_000)
}

test('a cifra é a da norma: o aparelho lê, e cada envio sai diferente', async () => {
  const dev = await device('a')
  const message = { title: 'Oi', body: 'Teste com acento: ç', url: '/dashboard', tag: 't' }
  const sub = { p256dh: dev.inscricao.keys.p256dh, auth: dev.inscricao.keys.auth }
  const [one, two] = [await encrypt(sub, message), await encrypt(sub, message)]
  assert.deepEqual(await read(dev, one), message)
  assert.notDeepEqual(one, two)
})

test('liga, recebe o teste com a mesma chave sempre, e desliga', async () => {
  const dev = await device('ana1')
  const first = await call('ana', 'GET')
  assert.equal(first.status, 200)
  assert.equal(fromB64url(first.chave).length, 65)
  assert.equal((await call('ana', 'GET')).chave, first.chave)

  const on = await call('ana', 'POST', { inscricao: dev.inscricao })
  assert.equal(on.status, 200)
  await settle()
  assert.equal(pushed.length, 1)
  assert.equal(pushed[0].headers['Content-Encoding'], 'aes128gcm')
  await checkVapid(pushed[0].headers.Authorization, first.chave, dev.inscricao.endpoint)
  assert.equal((await read(dev, pushed[0].body)).title, 'Avisos ligados')

  assert.equal((await call('ana', 'DELETE', null, `?endereco=${encodeURIComponent(dev.inscricao.endpoint)}`)).status, 200)
  await call('ana', 'PUT', { contagem: { '2099-01-01': 1 } })
  assert.equal(await servidor.scheduled({}, env), undefined)
  assert.equal(pushed.length, 1)
})

test('recusa endereço que não é de serviço de aviso, contagem errada, suporte e conta vencida', async () => {
  const dev = await device('x')
  for (const endpoint of ['https://exemplo.com/push', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.exemplo.com/x']) {
    assert.equal((await call('ana', 'POST', { inscricao: { ...dev.inscricao, endpoint } })).status, 400)
  }
  assert.equal((await call('ana', 'POST', { inscricao: { ...dev.inscricao, keys: { p256dh: 'abc', auth: 'abc' } } })).status, 400)
  assert.equal((await call('ana', 'PUT', { contagem: { amanha: 1 } })).status, 400)
  assert.equal((await call('ana', 'PUT', { contagem: { '2099-01-01': 'Maria' } })).status, 400)
  assert.equal((await call('sup', 'POST', { inscricao: dev.inscricao })).status, 403)
  users.ana.pagoAte = { timestampValue: new Date(Date.now() - 30 * 86_400_000).toISOString() }
  assert.equal((await call('ana', 'POST', { inscricao: dev.inscricao })).status, 403)
  assert.equal((await call('ana', 'DELETE', null, '?endereco=x')).status, 200)
  assert.equal(pushed.length, 0)
})

test('às 9h: um aviso por aparelho e por dia, só para quem tem clientes de amanhã, e aparelho que saiu é tirado', async () => {
  const now = Date.parse('2026-12-24T12:00:00Z') // 9h em Brasília
  const [a1, a2, b1] = [await device('a1'), await device('a2'), await device('b1')]
  await call('ana', 'POST', { inscricao: a1.inscricao })
  await call('ana', 'POST', { inscricao: a2.inscricao })
  await call('bia', 'POST', { inscricao: b1.inscricao })
  await settle()
  pushed = []
  await call('ana', 'PUT', { contagem: { '2026-12-25': 3, '2026-12-26': 1 } })
  await call('bia', 'PUT', { contagem: { '2026-12-26': 2 } })
  gone.add(a2.inscricao.endpoint)

  const { remindTomorrow } = await import('./push.mjs')
  assert.equal(await remindTomorrow(env, now), 2)
  assert.deepEqual(pushed.map(p => p.url).sort(), [a1.inscricao.endpoint, a2.inscricao.endpoint].sort())
  const notice = await read(a1, pushed.find(p => p.url === a1.inscricao.endpoint).body)
  assert.match(notice.body, /Amanhã você tem 3 clientes que ainda não confirmaram/)
  assert.equal(notice.url, '/dashboard')

  // A rodada seguinte não repete, e o aparelho que saiu não está mais na lista
  assert.equal(await remindTomorrow(env, now + 600_000), 0)
  gone.clear()
  assert.equal(await remindTomorrow(env, now + 86_400_000), 2) // dia 26: a1 (1) e b1 (2)
  assert.ok(!pushed.slice(2).some(p => p.url === a2.inscricao.endpoint))
})

test('às 9h: vai em rodadas pequenas, e contagem antiga não avisa', async () => {
  const now = Date.parse('2026-12-24T12:00:00Z')
  for (let i = 0; i < REMINDERS_PER_RUN + 2; i++) {
    users[`p${i}`] = admin(`p${i}`)
    await call(`p${i}`, 'POST', { inscricao: (await device(`p${i}`)).inscricao })
    await call(`p${i}`, 'PUT', { contagem: { '2026-12-25': 1 } })
  }
  await settle()
  const { remindTomorrow } = await import('./push.mjs')
  assert.equal(await remindTomorrow(env, now), REMINDERS_PER_RUN)
  assert.equal(await remindTomorrow(env, now + 600_000), 2)
  // Mais de uma semana sem abrir o app: a contagem pode estar errada
  assert.equal(await remindTomorrow(env, now + 9 * 86_400_000), 0)
})

test('pedido novo pela página avisa os aparelhos da profissional, só com o primeiro nome', async () => {
  const dev = await device('ana-pedido')
  await call('ana', 'POST', { inscricao: dev.inscricao })
  await settle()
  pushed = []
  const hour = 3_600_000
  const at = new Date(Date.now() + 5 * hour - 3 * hour).toISOString().slice(0, 16) + '-03:00'
  await visit('/api/horarios', { method: 'PUT', headers: auth('ana'), body: JSON.stringify({ horarios: [at] }) })
  const page = { slug: 'ana', name: 'Ana Exemplo', city: '', about: '', phone: '00900000000', instagram: '', services: [{ id: 's', name: 'Noiva', price: 300 }], showTimes: true, booking: true }
  await visit('/api/pagina', { method: 'PUT', headers: auth('ana'), body: JSON.stringify(page) })
  const sent = await visit('/ana/marcar', {
    method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': '1.1.1.1' },
    body: new URLSearchParams({ h: at, servico: 's', nome: 'Maria Silva', whatsapp: '11987654321', site: '' }).toString(),
  })
  assert.equal(sent.status, 303)
  await settle()
  assert.equal(pushed.length, 1)
  const notice = await read(dev, pushed[0].body)
  assert.equal(notice.title, 'Pedido de horário')
  assert.match(notice.body, new RegExp(`^Maria pediu .+, às ${at.slice(11, 16)} · Noiva\\.`))
  assert.doesNotMatch(notice.body, /Silva|9876/)
  assert.equal(notice.badge, 1)
})
