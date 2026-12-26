/**
 * Servidor de cobrança: cria a assinatura no Asaas e, quando ela é paga, aumenta o vencimento da
 * conta no Firestore. Se o pagamento é devolvido ou contestado, a conta fica só para consulta.
 * O pagamento acontece na página do Asaas.
 *
 *   GET    /assinatura  situação da assinatura de quem chamou
 *   POST   /assinatura  assina ou troca de plano: { plano, forma, documento } e devolve a página de pagamento
 *   DELETE /assinatura  cancela: { motivo, comentario }, opcionais; o acesso vale até o vencimento, e o dono recebe um e-mail (aviso.mjs)
 *   POST   /asaas       avisos do Asaas
 *   POST   /cadastro    e-mail para o dono quando chega um pedido de cadastro (cadastro.mjs)
 *   GET    /saude       responde { ok: true } se as variáveis estão certas, para o monitor (.github/workflows/monitor.yml)
 */
import { PLATFORM_NAME } from '../frontend/src/lib/brand.ts'
import { brazilDay, cleanCancelReason, cleanDocument, dayText, firstDueDay, MIN_PRICE, paidUntilAfter, PLANS, planPrice } from '../frontend/src/lib/domain/subscription.ts'
import * as asaas from './asaas.mjs'
import { avisarDono, quem } from './aviso.mjs'
import { signupNotice } from './cadastro.mjs'
import { configProblem } from './config.mjs'
import { lembretePix } from './lembrete.mjs'
import { baixarPrecos } from './precos.mjs'
import { RefusedError, UserError } from './erro.mjs'
import { callerAccount, endAccess, readAccount, saveAccess } from './firebase.mjs'
import { appError } from './erros.mjs'
import { endedLater, isPaid, isReversed, paidAgain, paidDay } from './situacao.mjs'

const BILLING_TYPES = { pix: 'PIX', cartao: 'CREDIT_CARD' }
const PAID_EVENTS = ['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED']
/** Estorno pedido (PAYMENT_REFUND_IN_PROGRESS) ou negado (PAYMENT_REFUND_DENIED) não muda nada. */
const REVERSED_EVENTS = ['PAYMENT_REFUNDED', 'PAYMENT_PARTIALLY_REFUNDED', 'PAYMENT_CHARGEBACK_REQUESTED']
/** Cartão recusado na renovação, ou cobrança no cartão que venceu sem pagar */
const REFUSED_EVENTS = ['PAYMENT_CREDIT_CARD_CAPTURE_REFUSED', 'PAYMENT_OVERDUE']
/** Com mais que isso pago, não há o que assinar. As regras só aceitam vencimentos até 800 dias à frente. */
const MAX_PAID_DAYS = 400

const keyOf = (object, test) => Object.keys(object).find(key => test(object[key])) ?? null

async function currentSubscription(env, account) {
  const [sub] = await asaas.activeSubscriptions(env, account.uid)
  if (!sub) return null
  const open = await asaas.openPayment(env, sub.id)
  const card = sub.billingType === BILLING_TYPES.cartao
  return {
    plano: keyOf(PLANS, p => p.cycle === sub.cycle),
    forma: keyOf(BILLING_TYPES, t => t === sub.billingType),
    valor: sub.value,
    /**
     * Cobrança a pagar: dia do vencimento, página do Asaas e se o cartão salvo foi recusado (a
     * cobrança venceu, ou o aviso de recusa já desligou a renovação de um cartão que estava salvo)
     */
    cobranca: open && {
      vence: open.dueDate,
      link: open.invoiceUrl,
      recusado: card && (open.status === 'OVERDUE' || (Boolean(sub.creditCard) && !account.autoRenew)),
    },
  }
}

async function subscribe(env, account, body) {
  const plan = Object.hasOwn(PLANS, body?.plano) ? body.plano : null
  const billingType = Object.hasOwn(BILLING_TYPES, body?.forma) ? BILLING_TYPES[body.forma] : null
  const document = cleanDocument(body?.documento)
  const value = plan && planPrice(plan, account.monthlyPrice)
  if (!value || !billingType) throw new UserError(400, 'Escolha o plano e a forma de pagamento.')
  if (!document) throw new UserError(400, 'Confira o CPF ou o CNPJ.')
  if (value < MIN_PRICE) throw new UserError(400, `O preço combinado é menor que R$ ${MIN_PRICE},00, o mínimo para cobrar. Fale com o suporte.`)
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

async function cancel(env, account, body) {
  const active = await asaas.activeSubscriptions(env, account.uid)
  for (const sub of active) await asaas.deleteSubscription(env, sub.id)
  if (account.autoRenew) await saveAccess(env, account.uid, { autoRenew: false })
  // Cancelar de novo, sem assinatura, não avisa outra vez
  if (active.length > 0) {
    const { reason, note } = cleanCancelReason(body)
    console.log(`Assinatura cancelada (${account.uid}). Motivo: ${reason ?? 'não respondeu'}`)
    await avisarDono(env, {
      assunto: `Assinatura cancelada: ${account.name || account.email}`,
      texto: [
        `${quem(account)} cancelou a assinatura do ${PLATFORM_NAME}.`,
        `O acesso continua até ${dayText(brazilDay(account.paidUntil))}. Depois, a conta fica só para consulta.`,
        '',
        `Motivo: ${reason ?? 'não respondeu'}`,
        ...(note ? [`Comentário: ${note}`] : []),
        '',
        `Para ver a conta, entre com a conta de suporte: ${env.APP_ORIGIN}/dashboard`,
      ].join('\n'),
    })
  }
  return {}
}

async function sameSecret(a, b) {
  const hash = async text => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const [x, y] = await Promise.all([hash(a), hash(b)])
  return x.reduce((diff, byte, i) => diff | (byte ^ y[i]), 0) === 0
}

const log = (payment, text) => { console.log(`Cobrança ${payment.id}: ${text}`); return {} }

async function paymentMade(env, payment) {
  const uid = payment.externalReference
  if (!isPaid(payment)) return log(payment, 'não está paga, ou foi devolvida ou contestada')
  if (endedLater(payment, await asaas.accountPayments(env, uid))) return log(payment, 'houve uma devolução depois dela')
  const sub = await asaas.subscription(env, payment.subscription)
  if (!keyOf(PLANS, p => p.cycle === sub?.cycle)) return log(payment, 'a assinatura não é de um plano do app')
  const paidUntil = paidUntilAfter({ dueDay: payment.dueDate, paidDay: paidDay(payment), cycle: sub.cycle })
  // Depois do primeiro pagamento, o Asaas guarda o cartão e as próximas cobranças saem sozinhas
  const autoRenew = (await asaas.activeSubscriptions(env, uid)).some(s => s.creditCard)
  return log(payment, await saveAccess(env, uid, { paidUntil, autoRenew }) ? 'vencimento atualizado' : 'nada a mudar')
}

async function paymentReversed(env, payment) {
  const uid = payment.externalReference
  if (!isReversed(payment)) return log(payment, 'o Asaas não confirma a devolução nem a contestação')
  if (paidAgain(payment, await asaas.accountPayments(env, uid))) return log(payment, 'devolvida, mas há um pagamento novo depois')
  const changed = await endAccess(env, uid, new Date())
  if (changed === null) return log(payment, 'devolvida, e a conta não tem vencimento')
  // Só na primeira vez: o aviso repetido encontra a conta já só para consulta. Antes de apagar a
  // assinatura, porque se o Asaas falhar ali o aviso volta, e aí a conta já mudou
  if (changed) {
    const account = await readAccount(env, uid).catch(() => null)
    await avisarDono(env, {
      assunto: `Pagamento devolvido ou contestado: ${account?.name || uid}`,
      texto: [
        `Uma cobrança de ${quem(account)} foi devolvida, ou contestada no cartão.`,
        `Cobrança no Asaas: ${payment.id}, de R$ ${Number(payment.value ?? 0).toFixed(2).replace('.', ',')}.`,
        'A assinatura foi encerrada, e a conta ficou só para consulta.',
      ].join('\n'),
    })
  }
  // Sem isto, o cartão seria cobrado de novo. As cobranças não pagas somem junto
  for (const sub of await asaas.activeSubscriptions(env, uid)) await asaas.deleteSubscription(env, sub.id)
  return log(payment, `devolvida ou contestada, ${changed ? 'a conta ficou' : 'a conta já estava'} só para consulta`)
}

/**
 * O cartão salvo não passou na renovação. A renovação deixa de ser automática: assim o app volta a
 * mostrar o aviso de vencimento e o botão para pagar na página do Asaas, onde dá para usar outro
 * cartão. O dono recebe um e-mail uma vez. Quando a cobrança for paga, a renovação volta sozinha.
 */
async function paymentRefused(env, payment) {
  if (payment.billingType !== BILLING_TYPES.cartao) return log(payment, 'venceu, e não é no cartão')
  if (!['PENDING', 'OVERDUE'].includes(payment.status)) return log(payment, 'não está em aberto')
  const sub = await asaas.subscription(env, payment.subscription)
  if (sub?.status !== 'ACTIVE' || sub.deleted) return log(payment, 'a assinatura não está ativa')
  const uid = payment.externalReference
  const changed = await saveAccess(env, uid, { autoRenew: false })
  if (!changed) return log(payment, changed === null ? 'cartão recusado, e a conta não tem vencimento' : 'cartão recusado, e a renovação já estava desligada')
  const account = await readAccount(env, uid).catch(() => null)
  await avisarDono(env, {
    assunto: `Cartão recusado: ${account?.name || uid}`,
    texto: [
      `O cartão de ${quem(account)} não passou na cobrança que vence em ${dayText(payment.dueDate)}.`,
      `O app já mostra o aviso para pagar com outro cartão. ${account?.paidUntil ? `Sem o pagamento, o acesso vence em ${dayText(brazilDay(account.paidUntil))}.` : ''}`.trim(),
      '',
      `Para ver a conta, entre com a conta de suporte: ${env.APP_ORIGIN}/dashboard`,
    ].join('\n'),
  })
  return log(payment, 'cartão recusado, a renovação foi desligada')
}

/**
 * Aviso do Asaas. Do aviso só se aproveitam o nome e o id da cobrança: o resto é perguntado ao
 * Asaas. Receber duas vezes não muda nada. A fila é uma só para todas as contas, e um erro daqui
 * para a fila até dar certo: só responde erro o que pode funcionar na próxima tentativa.
 */
async function paymentNotice(env, request) {
  if (!await sameSecret(request.headers.get('asaas-access-token') ?? '', env.ASAAS_WEBHOOK_TOKEN)) {
    throw new UserError(401, 'Aviso recusado.')
  }
  const notice = await request.json().catch(() => null)
  const event = notice?.event
  const handle = PAID_EVENTS.includes(event) ? paymentMade
    : REVERSED_EVENTS.includes(event) ? paymentReversed
      : REFUSED_EVENTS.includes(event) ? paymentRefused : null
  const id = notice?.payment?.id
  if (!handle || typeof id !== 'string') return {}
  try {
    const payment = await asaas.payment(env, id)
    // Cobranças feitas à mão no painel não têm a conta do app, ou têm outra referência, como "pedido/5"
    if (!payment?.subscription || !/^[\w-]+$/.test(payment.externalReference ?? '')) return log({ id }, 'não é de uma assinatura do app')
    return await handle(env, payment)
  } catch (err) {
    if (!(err instanceof RefusedError || err instanceof UserError)) throw err
    console.error(`Cobrança ${id}: aviso deixado de lado. ${err.message}`)
    // Tentar de novo não resolve: alguém precisa olhar a cobrança e, se for o caso, ajustar a conta à mão
    await avisarDono(env, {
      assunto: 'Aviso do Asaas não processado',
      texto: [
        `O servidor de cobrança não conseguiu processar um aviso do Asaas (${event}).`,
        `Cobrança no Asaas: ${id}`,
        `Motivo: ${err.message}`,
        '',
        'Confira a cobrança no painel do Asaas e, se ela foi paga ou devolvida, ajuste o vencimento da conta pela lista do suporte.',
        'O registro completo fica em Cloudflare › Workers › blush-cobranca › Logs (3 dias).',
      ].join('\n'),
    })
    return {}
  }
}

async function route(env, request) {
  const path = `${request.method} ${new URL(request.url).pathname}`
  // As variáveis já foram conferidas antes de chegar aqui: com erro, responde 500
  if (path === 'GET /saude') return { ok: true }
  if (path === 'POST /asaas') return paymentNotice(env, request)
  if (path === 'POST /erro') return appError(env, request)
  if (path === 'POST /cadastro') return signupNotice(env, request)
  if (!/^(GET|POST|DELETE) \/assinatura$/.test(path)) throw new UserError(404, 'Endereço não encontrado.')
  const account = await callerAccount(env, request.headers.get('Authorization'))
  if (account.role !== 'admin' || !account.paidUntil) throw new UserError(403, 'Esta conta não precisa de assinatura.')
  if (request.method === 'GET') return { assinatura: await currentSubscription(env, account) }
  if (request.method === 'DELETE') return cancel(env, account, await request.json().catch(() => null))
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
    const stopped = await asaas.resumeWebhooks(env)
    console.log(`Filas de avisos religadas: ${stopped}`)
    if (stopped > 0) {
      await avisarDono(env, {
        assunto: 'A fila de avisos do Asaas tinha parado',
        texto: [
          'O Asaas parou de mandar os avisos de pagamento porque o servidor de cobrança falhou 15 vezes seguidas.',
          'A fila foi religada agora, e os avisos guardados (até 14 dias) vão chegar.',
          '',
          'Se isso se repetir, veja o motivo em Cloudflare › Workers › blush-cobranca › Logs, e confira se algum pagamento',
          'feito nesses dias não mudou o vencimento da conta.',
        ].join('\n'),
      })
    }
    // O preço e o lembrete não podem atrapalhar a fila: um erro aqui fica só no registro
    try {
      console.log(`Preço novo aplicado: ${await baixarPrecos(env)} assinatura(s)`)
    } catch (err) {
      console.error(`Preço novo não foi aplicado. ${err.message}`)
    }
    try {
      console.log(`Lembrete do Pix: ${await lembretePix(env)} pessoa(s)`)
    } catch (err) {
      console.error(`Lembrete do Pix não saiu. ${err.message}`)
    }
  },
}
