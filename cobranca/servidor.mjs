/**
 * Servidor de cobrança: cria a assinatura no Asaas e, quando ela é paga, aumenta o vencimento da
 * conta no Firestore. O pagamento acontece na página do Asaas.
 *
 *   GET    /assinatura  situação da assinatura de quem chamou
 *   POST   /assinatura  assina ou troca de plano: { plano, forma, documento } e devolve a página de pagamento
 *   DELETE /assinatura  cancela; o acesso vale até o vencimento
 *   POST   /asaas       avisos do Asaas
 */
import { PLATFORM_NAME } from '../frontend/src/lib/brand.ts'
import { cleanDocument, firstDueDay, paidUntilAfter, PLANS, planPrice } from '../frontend/src/lib/domain/subscription.ts'
import * as asaas from './asaas.mjs'
import { configProblem } from './config.mjs'
import { UserError } from './erro.mjs'
import { callerAccount, saveAccess } from './firebase.mjs'

const BILLING_TYPES = { pix: 'PIX', cartao: 'CREDIT_CARD' }
const PAID = ['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH']
/** Com mais que isso pago, não há o que assinar. As regras só aceitam vencimentos até 800 dias à frente. */
const MAX_PAID_DAYS = 400

const keyOf = (object, test) => Object.keys(object).find(key => test(object[key])) ?? null

async function currentSubscription(env, uid) {
  const [sub] = await asaas.activeSubscriptions(env, uid)
  if (!sub) return null
  const open = await asaas.openPayment(env, sub.id)
  return {
    plano: keyOf(PLANS, p => p.cycle === sub.cycle),
    forma: keyOf(BILLING_TYPES, t => t === sub.billingType),
    valor: sub.value,
    /** Cobrança a pagar: dia do vencimento e página do Asaas */
    cobranca: open && { vence: open.dueDate, link: open.invoiceUrl },
  }
}

async function subscribe(env, account, body) {
  const plan = Object.hasOwn(PLANS, body?.plano) ? body.plano : null
  const billingType = Object.hasOwn(BILLING_TYPES, body?.forma) ? BILLING_TYPES[body.forma] : null
  const document = cleanDocument(body?.documento)
  const value = plan && planPrice(plan, account.monthlyPrice)
  if (!value || !billingType) throw new UserError(400, 'Escolha o plano e a forma de pagamento.')
  if (!document) throw new UserError(400, 'Confira o CPF ou o CNPJ.')
  if (account.paidUntil - Date.now() > MAX_PAID_DAYS * 86_400_000) throw new UserError(400, 'Seu acesso já está pago por mais de um ano.')

  const customer = await asaas.saveCustomer(env, { uid: account.uid, name: account.name, email: account.email, document })
  const previous = await asaas.activeSubscriptions(env, account.uid)
  const created = await asaas.createSubscription(env, {
    customer: customer.id,
    billingType,
    value,
    cycle: PLANS[plan].cycle,
    nextDueDate: firstDueDay(account.paidUntil, new Date()),
    description: `${PLATFORM_NAME}: assinatura ${PLANS[plan].label.toLowerCase()}`,
    externalReference: account.uid,
  })
  // Só depois de a nova existir. As cobranças não pagas das antigas somem junto
  for (const sub of previous) await asaas.deleteSubscription(env, sub.id)
  if (account.autoRenew) await saveAccess(env, account.uid, { autoRenew: false })

  const open = await asaas.openPayment(env, created.id)
  if (!open) throw new UserError(503, 'A cobrança ainda está sendo criada. Espere um minuto e abra esta tela de novo.')
  return { link: open.invoiceUrl }
}

async function cancel(env, account) {
  for (const sub of await asaas.activeSubscriptions(env, account.uid)) await asaas.deleteSubscription(env, sub.id)
  if (account.autoRenew) await saveAccess(env, account.uid, { autoRenew: false })
  return {}
}

async function sameSecret(a, b) {
  const hash = async text => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const [x, y] = await Promise.all([hash(a), hash(b)])
  return x.reduce((diff, byte, i) => diff | (byte ^ y[i]), 0) === 0
}

/**
 * Aviso do Asaas. Do aviso só se aproveita o id da cobrança: o resto é perguntado ao Asaas.
 * Um erro daqui responde 500, e o Asaas tenta de novo. Receber duas vezes não muda nada.
 */
async function paymentNotice(env, request) {
  if (!await sameSecret(request.headers.get('asaas-access-token') ?? '', env.ASAAS_WEBHOOK_TOKEN)) {
    throw new UserError(401, 'Aviso recusado.')
  }
  const id = (await request.json().catch(() => null))?.payment?.id
  const payment = typeof id === 'string' ? await asaas.payment(env, id) : null
  // Cobranças feitas à mão no painel não têm a conta do app, e são ignoradas
  if (!payment?.subscription || !payment.externalReference || !PAID.includes(payment.status)) return {}
  const sub = await asaas.subscription(env, payment.subscription)
  const paidUntil = paidUntilAfter({
    dueDay: payment.dueDate,
    paidDay: payment.clientPaymentDate ?? payment.confirmedDate ?? payment.paymentDate ?? payment.dueDate,
    cycle: sub.cycle,
  })
  // Depois do primeiro pagamento, o Asaas guarda o cartão e as próximas cobranças saem sozinhas
  const autoRenew = (await asaas.activeSubscriptions(env, payment.externalReference)).some(s => s.creditCard)
  const changed = await saveAccess(env, payment.externalReference, { paidUntil, autoRenew })
  console.log(`Cobrança ${payment.id}: ${changed ? 'vencimento atualizado' : 'nada a mudar'}`)
  return {}
}

async function route(env, request) {
  const path = `${request.method} ${new URL(request.url).pathname}`
  if (path === 'POST /asaas') return paymentNotice(env, request)
  if (!/^(GET|POST|DELETE) \/assinatura$/.test(path)) throw new UserError(404, 'Endereço não encontrado.')
  const account = await callerAccount(env, request.headers.get('Authorization'))
  if (account.role !== 'admin' || !account.paidUntil) throw new UserError(403, 'Esta conta não precisa de assinatura.')
  if (request.method === 'GET') return { assinatura: await currentSubscription(env, account.uid) }
  if (request.method === 'DELETE') return cancel(env, account)
  return subscribe(env, account, await request.json().catch(() => null))
}

export default {
  async fetch(request, env) {
    const headers = {
      'Access-Control-Allow-Origin': env.APP_ORIGIN ?? '',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE',
      'Access-Control-Max-Age': '86400',
      'Cache-Control': 'no-store',
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    try {
      const problem = configProblem(env)
      if (problem) throw new Error(problem)
      return Response.json(await route(env, request), { headers })
    } catch (err) {
      const known = err instanceof UserError
      if (!known) console.error(err.message)
      return Response.json({ erro: known ? err.message : 'A cobrança não respondeu. Tente de novo daqui a pouco.' }, { status: known ? err.status : 500, headers })
    }
  },

  async scheduled(_event, env) {
    const problem = configProblem(env)
    if (problem) throw new Error(problem)
    console.log(`Filas de avisos religadas: ${await asaas.resumeWebhooks(env)}`)
  },
}
