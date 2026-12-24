/**
 * Avisos no celular (Web Push), sem serviço pago: o próprio navegador entrega (Google, Apple, Mozilla
 * ou Microsoft, conforme o aparelho), e este servidor só monta e cifra cada aviso.
 *
 *   GET    /api/avisos            a chave pública que o app usa para inscrever o aparelho
 *   POST   /api/avisos            inscreve o aparelho e manda um aviso de teste
 *   PUT    /api/avisos            quantas clientes sem confirmar em cada um dos próximos dias (só números)
 *   DELETE /api/avisos?endereco=  tira o aparelho
 *
 * A chave do servidor (VAPID) é criada sozinha na primeira vez e fica no banco: quem lê o banco já teria
 * as inscrições, então ela não protege nada a mais num segredo à parte. Não há passo manual.
 *
 * Cifra conforme as normas RFC 8291 (conteúdo) e RFC 8292 (identificação do servidor).
 */
import { UserError } from '../cobranca/erro.mjs'
import { callerAccount } from '../cobranca/firebase.mjs'
import { accessState, READ_ONLY_MESSAGE } from '../frontend/src/lib/domain/subscription.ts'
import { cleanCounts, cleanSubscription, reminderNotice, testNotice, tomorrowInBrazil } from '../frontend/src/lib/domain/notices.ts'
import { PLATFORM_NAME } from '../frontend/src/lib/brand.ts'
import {
  deleteDevice, devicesOf, dropDevice, dueReminders, markReminded, pushKeys, saveCounts, saveDevice, savePushKeys,
} from './banco.mjs'

const text = new TextEncoder()
export const b64url = bytes => new Uint8Array(bytes).toBase64({ alphabet: 'base64url', omitPadding: true })
export const fromB64url = value => Uint8Array.fromBase64(value, { alphabet: 'base64url' })
const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

/** Quanto tempo o serviço do navegador guarda o aviso se o aparelho estiver desligado. */
const TTL_SECONDS = 12 * 3600
/** Avisos das 9h por rodada. Cada um gasta pouco processamento, e o plano grátis dá 10 ms por rodada. */
export const REMINDERS_PER_RUN = 10

/** Chave do servidor: a mesma para sempre, ou os aparelhos inscritos deixam de receber. */
async function serverKeys(env) {
  let saved = await pushKeys(env.DB)
  if (!saved) {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
    const publicKey = b64url(await crypto.subtle.exportKey('raw', pair.publicKey))
    const privateJwk = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey))
    // Dois pedidos juntos: fica a que chegou primeiro
    saved = await savePushKeys(env.DB, publicKey, privateJwk)
  }
  return saved
}

/** Identificação do servidor para o serviço de avisos (um JWT assinado, válido por 12 horas). */
async function vapid(env, endpoint, now) {
  const { publicKey, privateJwk } = await serverKeys(env)
  const key = await crypto.subtle.importKey('jwk', JSON.parse(privateJwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const part = value => b64url(text.encode(JSON.stringify(value)))
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + TTL_SECONDS, sub: env.APP_ORIGIN })}`
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(unsigned))
  return `vapid t=${unsigned}.${b64url(signature)}, k=${publicKey}`
}

async function hkdf(salt, secret, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}

/** Cifra o aviso para um aparelho: só ele lê, nem o serviço que entrega. */
export async function encrypt(device, message) {
  const devicePublic = fromB64url(device.p256dh)
  const ours = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const ourPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ours.publicKey))
  const theirs = await crypto.subtle.importKey('raw', devicePublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirs }, ours.privateKey, 256))
  const ikm = await hkdf(fromB64url(device.auth), shared, join(text.encode('WebPush: info\0'), devicePublic, ourPublic), 32)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const cek = await hkdf(salt, ikm, text.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, text.encode('Content-Encoding: nonce\0'), 12)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  // 2 marca o último (e único) pedaço
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, join(text.encode(JSON.stringify(message)), [2])))
  return join(salt, [0, 0, 16, 0], [ourPublic.length], ourPublic, sealed)
}

/** Manda um aviso. Aparelho que saiu (o navegador avisa com 404 ou 410) é tirado da lista. */
export async function send(env, device, message, now = Date.now()) {
  const response = await fetch(device.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapid(env, device.endpoint, now),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(TTL_SECONDS),
      Urgency: 'normal',
      Topic: message.tag,
    },
    body: await encrypt(device, message),
  }).catch(err => { console.error(`Aviso não saiu: ${err.message}`); return null })
  if (response && (response.status === 404 || response.status === 410)) await dropDevice(env.DB, device.endpoint)
  else if (response && !response.ok) console.error(`Aviso recusado: ${response.status}`)
  return response?.ok ?? false
}

/** Manda para todos os aparelhos do espaço. */
export async function notifySpace(env, space, message) {
  for (const device of await devicesOf(env.DB, space)) await send(env, device, message)
}

/** Só a dona da conta liga os avisos no aparelho dela; o suporte não. */
async function ownerSpace(env, request) {
  const account = await callerAccount(env, request.headers.get('Authorization'))
  if (account.role !== 'admin' || !account.tenantId) throw new UserError(403, 'Só a dona da conta liga os avisos.')
  // Com o acesso vencido, dá para desligar, mas não ligar
  if (accessState(account.paidUntil, new Date()) === 'readOnly' && ['POST', 'PUT'].includes(request.method)) throw new UserError(403, READ_ONLY_MESSAGE)
  return account.tenantId
}

const checked = (clean, value) => {
  try { return clean(value) } catch (err) { throw new UserError(400, err.message) }
}

export async function notices(env, request, url, ctx) {
  if (!['GET', 'POST', 'PUT', 'DELETE'].includes(request.method)) throw new UserError(405, 'Pedido não aceito.')
  const space = await ownerSpace(env, request)
  const body = request.method === 'POST' || request.method === 'PUT' ? await request.json().catch(() => null) : null
  if (request.method === 'POST') {
    const device = checked(cleanSubscription, body?.inscricao)
    await saveDevice(env.DB, space, device, Date.now())
    ctx?.waitUntil(send(env, device, testNotice(PLATFORM_NAME)))
  }
  if (request.method === 'PUT') await saveCounts(env.DB, space, checked(cleanCounts, body?.contagem), Date.now())
  if (request.method === 'DELETE') await deleteDevice(env.DB, space, url.searchParams.get('endereco') ?? '')
  return { chave: (await serverKeys(env)).publicKey }
}

/** Às 9h (Brasília), em rodadas: quem tem clientes de amanhã sem confirmar recebe um aviso por aparelho. */
export async function remindTomorrow(env, now = Date.now()) {
  const day = tomorrowInBrazil(now)
  const due = await dueReminders(env.DB, day, now - 7 * 86_400_000, REMINDERS_PER_RUN)
  for (const device of due) {
    // Marca antes: se a rodada cair no meio, ninguém recebe duas vezes
    await markReminded(env.DB, device.endpoint, day)
    await send(env, device, reminderNotice(device.count), now)
  }
  return due.length
}
