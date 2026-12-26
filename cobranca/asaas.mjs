/** Chamadas à API do Asaas (https://docs.asaas.com). Os dados do cartão nunca passam por aqui. */
import { PLATFORM_NAME } from '../frontend/src/lib/brand.ts'
import { asaasUrl } from './config.mjs'
import { UserError } from './erro.mjs'

/** Devolve null quando o Asaas diz que não existe. */
async function call(env, method, path, body) {
  const response = await fetch(`${asaasUrl(env)}${path}`, {
    method,
    headers: { access_token: env.ASAAS_KEY, 'Content-Type': 'application/json', 'User-Agent': PLATFORM_NAME },
    ...(body && { body: JSON.stringify(body) }),
  })
  if (response.status === 404) return null
  const data = await response.json().catch(() => null)
  // O 400 explica o que corrigir, como "O CPF/CNPJ informado é inválido."
  if (response.status === 400 && data?.errors?.[0]?.description) throw new UserError(400, data.errors[0].description)
  if (!response.ok) throw new Error(`Asaas: ${method} ${path.split('?')[0]} respondeu ${response.status}`)
  return data
}

/** externalReference guarda o UID da conta: é o que liga o Asaas ao Firebase, sem gravar nada a mais no banco. */
const byAccount = uid => `externalReference=${encodeURIComponent(uid)}`

export async function saveCustomer(env, { uid, name, email, document }) {
  const data = { name, email, cpfCnpj: document, externalReference: uid }
  const found = await call(env, 'GET', `/customers?${byAccount(uid)}&limit=1`)
  if (found.data[0]) return call(env, 'PUT', `/customers/${found.data[0].id}`, data)
  // Sem os avisos do Asaas, que são pagos: quem avisa é o app
  return call(env, 'POST', '/customers', { ...data, notificationDisabled: true })
}

export async function activeSubscriptions(env, uid) {
  return (await call(env, 'GET', `/subscriptions?${byAccount(uid)}&status=ACTIVE&limit=20`)).data
}

/** Todas as assinaturas ativas, de todas as contas, de 100 em 100. */
export async function activeAll(env) {
  const all = []
  for (let offset = 0; ; offset += 100) {
    const page = await call(env, 'GET', `/subscriptions?status=ACTIVE&limit=100&offset=${offset}`)
    all.push(...(page?.data ?? []))
    if (!page?.hasMore) return all
  }
}

/** Muda o valor das próximas cobranças e das que ainda não foram pagas. */
export const updateSubscriptionValue = (env, id, value) =>
  call(env, 'PUT', `/subscriptions/${id}`, { value, updatePendingPayments: true })

export const subscription = (env, id) => call(env, 'GET', `/subscriptions/${id}`)
export const payment = (env, id) => call(env, 'GET', `/payments/${encodeURIComponent(id)}`)
export const createSubscription = (env, data) => call(env, 'POST', '/subscriptions', data)
/** Apaga também as cobranças ainda não pagas. */
export const deleteSubscription = (env, id) => call(env, 'DELETE', `/subscriptions/${id}`)

/** As cobranças de uma conta, de todas as assinaturas. O limite cobre mais de oito anos de mensalidades. */
export async function accountPayments(env, uid) {
  return (await call(env, 'GET', `/payments?${byAccount(uid)}&limit=100`)).data
}

/** Cobranças no Pix de um dia, numa situação ("PENDING" ou "OVERDUE"), de todas as contas. Até 100. */
export async function pixDueOn(env, day, status) {
  const query = `billingType=PIX&status=${status}&dueDate%5Bge%5D=${day}&dueDate%5Ble%5D=${day}&limit=100`
  return (await call(env, 'GET', `/payments?${query}`)).data ?? []
}

/** A cobrança a pagar que vence primeiro, ou null. */
export async function openPayment(env, subscriptionId) {
  const list = await call(env, 'GET', `/subscriptions/${subscriptionId}/payments`)
  return (list?.data ?? [])
    .filter(p => p.status === 'PENDING' || p.status === 'OVERDUE')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null
}

/** O Asaas para a fila depois de 15 avisos sem resposta, e guarda os avisos por 14 dias. */
export async function resumeWebhooks(env) {
  const { data } = await call(env, 'GET', '/webhooks')
  const stopped = data.filter(w => w.interrupted && new URL(w.url).pathname === '/asaas')
  for (const webhook of stopped) await call(env, 'PUT', `/webhooks/${webhook.id}`, { interrupted: false })
  return stopped.length
}
