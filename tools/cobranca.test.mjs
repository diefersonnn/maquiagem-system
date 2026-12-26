/**
 * O servidor de cobrança inteiro, com as regras do Firestore e o login de verdade (emulador).
 * Só o Asaas é de mentira: responde como a API do sandbox, conferida em 16/12/2026.
 */
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, Timestamp } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import servidor from '../cobranca/servidor.mjs'
import { accessState, PLANS } from '../frontend/src/lib/domain/subscription.ts'

const DAY = 86_400_000
/** Dia 10 do mês que vem: até quando a conta dos testes tem acesso */
const DUE = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 10)).toISOString().slice(0, 10)
const DUE_END = new Date(`${DUE}T23:59:59.999-03:00`)
const SECRET = 'segredo-dos-avisos-com-mais-de-32-letras'
const AUTH = 'http://127.0.0.1:9095/identitytoolkit.googleapis.com'

/** Guarda clientes, assinaturas e cobranças como o Asaas. */
function fakeAsaas() {
  const db = { customers: [], subscriptions: [], payments: [], calls: [] }
  const list = data => ({ data })
  const routes = {
    'GET /customers': q => list(db.customers.filter(c => c.externalReference === q.get('externalReference'))),
    'POST /customers': (_q, body) => {
      if (body.cpfCnpj === '11111111111') return null
      const customer = { id: `cus_${db.customers.length + 1}`, ...body }
      db.customers.push(customer)
      return customer
    },
    'PUT /customers': (_q, body, id) => Object.assign(db.customers.find(c => c.id === id), body),
    'GET /subscriptions': (q, _body, id) => (id
      ? db.subscriptions.find(s => s.id === id)
      : list(db.subscriptions.filter(s => s.status === 'ACTIVE' && (!q.has('externalReference') || s.externalReference === q.get('externalReference'))))),
    'PUT /subscriptions': (_q, body, id) => {
      const { updatePendingPayments, ...change } = body
      const sub = Object.assign(db.subscriptions.find(s => s.id === id), change)
      if (updatePendingPayments) for (const p of db.payments) if (p.subscription === id && p.status === 'PENDING') Object.assign(p, change)
      return sub
    },
    'POST /subscriptions': (_q, body) => {
      const sub = { id: `sub_${db.subscriptions.length + 1}`, status: 'ACTIVE', deleted: false, ...body }
      db.subscriptions.push(sub)
      db.charge(sub, body.nextDueDate)
      return sub
    },
    'DELETE /subscriptions': (_q, _body, id) => {
      Object.assign(db.subscriptions.find(s => s.id === id), { status: 'INACTIVE', deleted: true })
      db.payments = db.payments.filter(p => p.subscription !== id || p.status !== 'PENDING')
      return { deleted: true, id }
    },
    'GET /payments': (q, _body, id) => {
      if (id) return db.payments.find(p => p.id === id)
      // Lista de todas as contas, como o lembrete do Pix pede
      if (q.has('billingType')) {
        return list(db.payments.filter(p => p.billingType === q.get('billingType') && p.status === q.get('status')
          && p.dueDate >= q.get('dueDate[ge]') && p.dueDate <= q.get('dueDate[le]')))
      }
      return list(db.payments.filter(p => p.externalReference === q.get('externalReference')))
    },
    'GET /webhooks': () => list([]),
  }
  db.charge = (sub, dueDate) => {
    const id = `pay_${Math.random().toString(36).slice(2)}`
    const payment = { id, subscription: sub.id, externalReference: sub.externalReference, billingType: sub.billingType, value: sub.value, dueDate, status: 'PENDING', invoiceUrl: `https://asaas.exemplo/i/${id}` }
    db.payments.push(payment)
    return payment
  }
  const server = createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    const url = new URL(req.url, 'http://x'), [, name, id, child] = url.pathname.split('/')
    db.calls.push(`${req.method} ${url.pathname}`)
    const answer = child === 'payments'
      ? list(db.payments.filter(p => p.subscription === id))
      : routes[`${req.method} /${name}`]?.(url.searchParams, raw && JSON.parse(raw), id)
    const status = answer === null ? 400 : answer ? 200 : 404
    const down = db.down || (db.failOn && db.calls.at(-1).startsWith(db.failOn))
    res.writeHead(down ? 503 : status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(down ? {} : answer ?? (status === 400 ? { errors: [{ description: 'O CPF/CNPJ informado é inválido.' }] } : {})))
  })
  return { db, server }
}

describe('servidor de cobrança', () => {
  const { db, server } = fakeAsaas()
  let rules, env, ana, support
  /** E-mails ao dono */
  const sent = []
  const quiet = [vi.spyOn(console, 'log').mockImplementation(() => {}), vi.spyOn(console, 'error').mockImplementation(() => {})]

  const signUp = async email => {
    const response = await fetch(`${AUTH}/v1/accounts:signUp?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'senha-local-1', returnSecureToken: true }) })
    const { localId, idToken } = await response.json()
    return { uid: localId, token: idToken }
  }
  const asAdmin = fn => rules.withSecurityRulesDisabled(ctx => fn(ctx.firestore()))
  const save = (uid, data) => asAdmin(f => setDoc(doc(f, `users/${uid}`), data))
  const read = async uid => { let data; await asAdmin(async f => { data = (await getDoc(doc(f, `users/${uid}`))).data() }); return data }
  const until = async uid => (await read(uid)).pagoAte.toDate().toISOString()

  const call = async (who, method = 'GET', body) => {
    const response = await servidor.fetch(new Request('https://cobranca.exemplo.com.br/assinatura', { method, headers: { Authorization: `Bearer ${who.token}` }, ...(body && { body: JSON.stringify(body) }) }), env)
    return { status: response.status, body: await response.json() }
  }
  const order = { plano: 'mensal', forma: 'pix', documento: '249.715.637-92' }
  const notify = async (payment, token = SECRET, event = 'PAYMENT_RECEIVED') => (await servidor.fetch(new Request('https://cobranca.exemplo.com.br/asaas', {
    method: 'POST', headers: { 'asaas-access-token': token }, body: JSON.stringify({ id: 'evt', event, payment: { id: payment.id } }),
  }), env)).status
  const pay = (payment, paidDay) => {
    Object.assign(payment, { status: payment.billingType === 'PIX' ? 'RECEIVED' : 'CONFIRMED', clientPaymentDate: paidDay })
    if (payment.billingType === 'CREDIT_CARD') db.subscriptions.find(s => s.id === payment.subscription).creditCard = { creditCardNumber: '2220' }
    return payment
  }

  const today = new Date().toISOString().slice(0, 10)
  const yesterday = new Date(Date.now() - DAY).toISOString().slice(0, 10)
  /** Devolve pelo painel do Asaas. Com um valor, é parcial, e a situação continua a mesma. */
  const refund = (payment, { value, day = today, status = 'DONE' } = {}) => {
    const done = { status, value: value ?? payment.value, dateCreated: `${day} 10:00:00` }
    return Object.assign(payment, { refunds: [...payment.refunds ?? [], done] }, !value && status === 'DONE' && { status: 'REFUNDED' })
  }
  const refunded = (payment, event = 'PAYMENT_REFUNDED') => notify(payment, SECRET, event)
  const state = async () => accessState((await read(ana.uid)).pagoAte.toDate(), new Date())
  /** Grava como a pessoa, pelas regras: é o que o app faz. */
  const write = () => setDoc(doc(rules.authenticatedContext(ana.uid).firestore(), `tenants/${ana.uid}/clients/1`), { value: 1 })
  const subscribeAndPay = async (change = {}, paidDay = today) => {
    await call(ana, 'POST', { ...order, ...change })
    const payment = pay(db.payments.at(-1), paidDay)
    expect(await notify(payment)).toBe(200)
    return payment
  }

  beforeAll(async () => {
    rules = await initializeTestEnvironment({ projectId: 'demo-cobranca', firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 } })
    await new Promise(resolve => { server.listen(0, '127.0.0.1', resolve) })
    const n = Date.now()
    const billing = await signUp(`cobranca-${n}@exemplo.com`)
    ana = await signUp(`ana-${n}@exemplo.com`)
    support = await signUp(`suporte-${n}@exemplo.com`)
    env = {
      FIREBASE_PROJECT_ID: 'demo-cobranca', FIREBASE_API_KEY: 'x', APP_ORIGIN: 'https://app.exemplo.com.br',
      ASAAS_KEY: '$aact_hmlg_exemplo', ASAAS_WEBHOOK_TOKEN: SECRET, BILLING_EMAIL: `cobranca-${n}@exemplo.com`, BILLING_PASSWORD: 'senha-local-1',
      FIREBASE_AUTH_URL: AUTH, FIRESTORE_URL: 'http://127.0.0.1:8085', ASAAS_URL: `http://127.0.0.1:${server.address().port}`,
      AVISO_EMAIL: 'dono@exemplo.com', EMAIL_AVISO: { send: async message => { sent.push(message) } },
    }
    await save(billing.uid, { role: 'cobranca' })
    await save(support.uid, { role: 'suporte', nome: 'Suporte' })
  })
  afterAll(async () => { quiet.forEach(spy => spy.mockRestore()); server.close(); await rules.cleanup() })

  const account = change => save(ana.uid, { role: 'admin', tenantId: ana.uid, nome: 'Ana Exemplo', email: 'ana@exemplo.com', pagoAte: Timestamp.fromDate(DUE_END), ...change })
  beforeEach(async () => {
    Object.assign(db, { customers: [], subscriptions: [], payments: [], calls: [], down: false, failOn: '' })
    sent.length = 0
    await account()
  })

  it('assina no teste grátis: a cobrança vence no fim do teste, e o pagamento soma um mês', async () => {
    expect((await call(ana)).body).toEqual({ assinatura: null })
    const { status, body } = await call(ana, 'POST', order)
    const [payment] = db.payments
    expect([status, body.link]).toEqual([200, payment.invoiceUrl])
    expect(db.customers[0]).toMatchObject({ name: 'Ana Exemplo', cpfCnpj: '24971563792', externalReference: ana.uid, notificationDisabled: true })
    expect(db.subscriptions[0]).toMatchObject({ billingType: 'PIX', cycle: 'MONTHLY', value: 34.9, nextDueDate: DUE })
    expect((await call(ana)).body.assinatura).toEqual({ plano: 'mensal', forma: 'pix', valor: 34.9, cobranca: { vence: DUE, link: payment.invoiceUrl, recusado: false } })

    // Aviso de algo não pago não libera nada
    expect(await notify(payment)).toBe(200)
    expect(await until(ana.uid)).toBe(DUE_END.toISOString())
  })

  it('pagamento atualiza o vencimento uma vez só, mesmo com o aviso repetido', async () => {
    const soon = new Date(Date.now() + 5 * DAY)
    await account({ pagoAte: Timestamp.fromDate(soon) })
    await call(ana, 'POST', order)
    const payment = pay(db.payments[0], new Date().toISOString().slice(0, 10))
    expect(await notify(payment, 'outro-segredo')).toBe(401)
    expect(await until(ana.uid)).toBe(soon.toISOString())
    expect(await notify(payment)).toBe(200)
    const after = await until(ana.uid)
    expect(new Date(after) - soon).toBeGreaterThan(27 * DAY)
    expect(await notify(payment)).toBe(200)
    expect(await until(ana.uid)).toBe(after)
    expect(await read(ana.uid)).toMatchObject({ role: 'admin', tenantId: ana.uid, nome: 'Ana Exemplo', email: 'ana@exemplo.com' })
    expect((await call(ana)).body.assinatura.cobranca).toBeNull()
  })

  it('cartão: depois do primeiro pagamento, renova sozinho; cancelar para a renovação e mantém o acesso', async () => {
    await account({ pagoAte: Timestamp.fromMillis(Date.now() + 5 * DAY) })
    await call(ana, 'POST', { ...order, plano: 'anual', forma: 'cartao' })
    expect(db.subscriptions[0]).toMatchObject({ billingType: 'CREDIT_CARD', cycle: 'YEARLY', value: 358.8 })
    await notify(pay(db.payments[0], new Date().toISOString().slice(0, 10)))
    expect((await read(ana.uid)).renovaSozinha).toBe(true)
    const paidUntil = await until(ana.uid)
    expect((await call(ana, 'DELETE', { motivo: 'preco', comentario: 'Ficou caro\nneste mês' })).status).toBe(200)
    expect((await call(ana)).body).toEqual({ assinatura: null })
    expect(await read(ana.uid)).toMatchObject({ renovaSozinha: false })
    expect(await until(ana.uid)).toBe(paidUntil)
    // O dono fica sabendo uma vez só, mesmo cancelando de novo
    expect((await call(ana, 'DELETE')).status).toBe(200)
    expect(sent.map(m => [m.to, m.subject])).toEqual([['dono@exemplo.com', 'Assinatura cancelada: Ana Exemplo']])
    expect(sent[0].text).toContain('Ana Exemplo (ana@exemplo.com) cancelou a assinatura')
    expect(sent[0].text).toContain('Motivo: O preço\nComentário: Ficou caro neste mês')
  })

  it('cancelar sem o e-mail configurado, ou com o envio falhando, funciona igual', async () => {
    await call(ana, 'POST', order)
    const failing = { send: async () => { throw new Error('não verificado') } }
    const response = await servidor.fetch(new Request('https://cobranca.exemplo.com.br/assinatura', { method: 'DELETE', headers: { Authorization: `Bearer ${ana.token}` } }), { ...env, EMAIL_AVISO: failing })
    expect(response.status).toBe(200)
    expect(db.subscriptions[0].status).toBe('INACTIVE')
  })

  it('motivo fora da lista, ou sem corpo, cancela igual e diz que não respondeu', async () => {
    await call(ana, 'POST', order)
    expect((await call(ana, 'DELETE', { motivo: 'constructor' })).status).toBe(200)
    expect(db.subscriptions[0].status).toBe('INACTIVE')
    expect(sent[0].text).toContain('Motivo: não respondeu')
    expect(sent[0].text).not.toContain('Comentário')
  })

  it('cartão recusado na renovação: desliga a renovação, mostra o aviso e avisa o dono uma vez; pagar religa', async () => {
    await account({ pagoAte: Timestamp.fromMillis(Date.now() + 5 * DAY) })
    await subscribeAndPay({ forma: 'cartao' })
    expect((await read(ana.uid)).renovaSozinha).toBe(true)
    const renewal = db.charge(db.subscriptions[0], today)
    expect((await call(ana)).body.assinatura.cobranca).toMatchObject({ vence: today, recusado: false })

    expect(await notify(renewal, SECRET, 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED')).toBe(200)
    expect((await read(ana.uid)).renovaSozinha).toBe(false)
    expect((await call(ana)).body.assinatura.cobranca).toEqual({ vence: today, link: renewal.invoiceUrl, recusado: true })
    renewal.status = 'OVERDUE'
    expect(await notify(renewal, SECRET, 'PAYMENT_OVERDUE')).toBe(200)
    expect(sent.map(m => m.subject)).toEqual(['Cartão recusado: Ana Exemplo'])
    expect(sent[0].text).toContain('Ana Exemplo (ana@exemplo.com)')

    // Pagou com outro cartão na página do Asaas: a renovação volta
    expect(await notify(pay(renewal, today))).toBe(200)
    expect((await read(ana.uid)).renovaSozinha).toBe(true)
  })

  it('Pix vencido, cobrança já paga ou assinatura cancelada não mexem na renovação', async () => {
    const pix = await subscribeAndPay()
    const late = Object.assign(db.charge(db.subscriptions[0], yesterday), { status: 'OVERDUE' })
    expect(await notify(late, SECRET, 'PAYMENT_OVERDUE')).toBe(200)
    const card = await subscribeAndPay({ forma: 'cartao' })
    expect(await notify(card, SECRET, 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED')).toBe(200)
    const before = await read(ana.uid)
    expect(before.renovaSozinha).toBe(true)
    const renewal = db.charge(db.subscriptions.at(-1), today)
    expect((await call(ana, 'DELETE')).status).toBe(200)
    sent.length = 0
    db.payments.push(renewal)
    expect(await notify(renewal, SECRET, 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED')).toBe(200)
    expect(sent).toEqual([])
    expect(pix.billingType).toBe('PIX')
  })

  it('lembrete do Pix: o dono recebe quem vence em 3 dias e quem venceu ontem, e o cartão fica de fora', async () => {
    const inDays = n => new Date(Date.now() + n * DAY).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
    await call(ana, 'POST', order)
    db.payments[0].dueDate = inDays(3)
    await servidor.scheduled({}, env)
    expect(sent.map(m => m.subject)).toEqual(['Lembrete do Pix: 1 pessoa para avisar'])
    expect(sent[0].text).toContain(`Oi, Ana! A assinatura do Blush vence em ${inDays(3).split('-').reverse().join('/')}. Para pagar no Pix: ${db.payments[0].invoiceUrl}`)

    // Venceu ontem: entra como vencido. No cartão, ou de outro dia, não entra
    sent.length = 0
    Object.assign(db.payments[0], { dueDate: inDays(-1), status: 'OVERDUE' })
    await servidor.scheduled({}, env)
    expect(sent[0].text).toContain('venceu em')
    sent.length = 0
    Object.assign(db.payments[0], { billingType: 'CREDIT_CARD' })
    await servidor.scheduled({}, env)
    Object.assign(db.payments[0], { billingType: 'PIX', dueDate: inDays(4), status: 'PENDING' })
    await servidor.scheduled({}, env)
    expect(sent).toEqual([])
  })

  it('preço novo: quem assinou pelo preço antigo passa ao atual, e o preço combinado fica', async () => {
    await call(ana, 'POST', order)
    const [sub] = db.subscriptions, [open] = db.payments
    Object.assign(sub, { value: 39.9 }); Object.assign(open, { value: 39.9 })
    await servidor.scheduled({}, env)
    expect([sub.value, open.value]).toEqual([PLANS.mensal.price, PLANS.mensal.price])
    expect(sent.map(m => m.subject)).toContain('Preço novo aplicado em 1 assinatura(s)')

    // No dia seguinte, não há o que mudar. Com preço combinado, nada muda
    sent.length = 0
    await servidor.scheduled({}, env)
    expect(sent.map(m => m.subject)).not.toContain('Preço novo aplicado em 1 assinatura(s)')
    await save(ana.uid, { ...(await read(ana.uid)), precoMensal: 39.9 })
    Object.assign(sub, { value: 39.9 })
    await servidor.scheduled({}, env)
    expect(sub.value).toBe(39.9)
  })

  it('com um ano pago, dá para assinar de novo e pagar adiantado; com mais que isso, não', async () => {
    await account({ pagoAte: Timestamp.fromMillis(Date.now() + 395 * DAY) })
    await call(ana, 'POST', { ...order, plano: 'anual', forma: 'cartao' })
    expect(await notify(pay(db.payments[0], new Date().toISOString().slice(0, 10)))).toBe(200)
    expect(new Date(await until(ana.uid)) - Date.now()).toBeGreaterThan(750 * DAY)
    expect((await call(ana, 'POST', order)).status).toBe(400)
    expect(db.subscriptions).toHaveLength(1)
  })

  it('trocar de plano deixa uma assinatura só, do mesmo cliente', async () => {
    await call(ana, 'POST', order)
    await call(ana, 'POST', { ...order, forma: 'cartao', documento: '12.ABC.345/01DE-35' })
    expect(db.customers).toHaveLength(1)
    expect(db.customers[0].cpfCnpj).toBe('12ABC34501DE35')
    expect(db.subscriptions.map(s => s.status)).toEqual(['INACTIVE', 'ACTIVE'])
    expect(db.payments).toHaveLength(1)
  })

  it('o preço vem do banco, e nunca de quem chama', async () => {
    await account({ precoMensal: 34.9 })
    expect((await call(ana, 'POST', { ...order, valor: 1, precoMensal: 1 })).status).toBe(200)
    expect(db.subscriptions[0].value).toBe(34.9)
    expect((await call(ana, 'POST', { ...order, plano: 'anual' })).status).toBe(400)
  })

  it('pedido inválido explica o motivo e não cria assinatura', async () => {
    for (const change of [{ plano: 'toString' }, { plano: undefined }, { forma: 'boleto' }, { documento: '123' }, { documento: 5 }]) {
      expect((await call(ana, 'POST', { ...order, ...change })).status).toBe(400)
    }
    expect((await call(ana, 'POST')).status).toBe(400)
    expect((await call(ana, 'POST', { ...order, documento: '111.111.111-11' })).body).toEqual({ erro: 'O CPF/CNPJ informado é inválido.' })
    expect(db.subscriptions).toHaveLength(0)
  })

  it('conta sem vencimento, do suporte ou de outra pessoa não assina', async () => {
    await account({ pagoAte: null })
    expect((await call(ana, 'POST', order)).status).toBe(403)
    expect((await call(support, 'POST', order)).status).toBe(403)
    const [head, , signature] = ana.token.split('.')
    const payload = btoa(JSON.stringify({ user_id: support.uid }))
    expect((await call({ token: `${head}.${payload}.${signature}` })).status).toBeGreaterThanOrEqual(401)
    expect(db.calls).toEqual([])
  })

  it('pagamento de conta que o suporte liberou não põe vencimento', async () => {
    await call(ana, 'POST', order)
    await account({ pagoAte: null })
    expect(await notify(pay(db.payments[0], DUE))).toBe(200)
    expect((await read(ana.uid)).pagoAte).toBeNull()
  })

  it.each([['Pix', { forma: 'pix' }], ['cartão', { forma: 'cartao', plano: 'anual' }]])('estorno total no %s: só consulta na hora, e a assinatura acaba', async (_name, change) => {
    const payment = await subscribeAndPay(change)
    expect(await state()).toBe('active')
    await assertSucceeds(write())
    // A próxima cobrança já existe, e o estorno pode ser de uma cobrança que não é a mais recente
    db.charge(db.subscriptions[0], DUE)
    expect(await refunded(refund(payment))).toBe(200)
    expect(await state()).toBe('readOnly')
    await assertFails(write())
    expect(await read(ana.uid)).toMatchObject({ role: 'admin', tenantId: ana.uid, nome: 'Ana Exemplo', email: 'ana@exemplo.com', renovaSozinha: false })
    expect(db.subscriptions.map(s => s.status)).toEqual(['INACTIVE'])
    expect(db.payments).toEqual([payment])

    // O mesmo aviso de novo, e os avisos de pagamento dela que chegarem depois, não mudam nada
    const after = await until(ana.uid)
    expect(await refunded(payment)).toBe(200)
    for (const event of ['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED']) expect(await notify(payment, SECRET, event)).toBe(200)
    expect(await until(ana.uid)).toBe(after)
    expect(sent.map(m => m.subject)).toEqual(['Pagamento devolvido ou contestado: Ana Exemplo'])
  })

  it('estorno parcial faz o mesmo, e o aviso de pagamento reenviado não devolve o acesso', async () => {
    const payment = await subscribeAndPay()
    expect(await refunded(refund(payment, { value: 10 }), 'PAYMENT_PARTIALLY_REFUNDED')).toBe(200)
    expect(payment.status).toBe('RECEIVED')
    expect(await state()).toBe('readOnly')
    expect(db.subscriptions[0].status).toBe('INACTIVE')
    const after = await until(ana.uid)
    expect(await notify(payment)).toBe(200)
    expect(await until(ana.uid)).toBe(after)
  })

  it('estorno pedido, negado ou que o Asaas não confirma não muda nada', async () => {
    const payment = await subscribeAndPay(), before = await read(ana.uid)
    expect(await refunded(payment)).toBe(200)
    refund(payment, { status: 'PENDING' })
    for (const event of ['PAYMENT_REFUND_IN_PROGRESS', 'PAYMENT_REFUND_DENIED', 'PAYMENT_REFUNDED', 'PAYMENT_PARTIALLY_REFUNDED', 'PAYMENT_CHARGEBACK_REQUESTED']) {
      expect(await refunded(payment, event)).toBe(200)
    }
    expect(await read(ana.uid)).toEqual(before)
    expect(db.subscriptions[0].status).toBe('ACTIVE')
  })

  it('contestação no cartão: só consulta, e vencer a disputa não devolve o acesso sozinha', async () => {
    const payment = await subscribeAndPay({ forma: 'cartao' })
    Object.assign(payment, { status: 'CHARGEBACK_REQUESTED', chargeback: { status: 'REQUESTED', disputeStartDate: today } })
    expect(await refunded(payment, 'PAYMENT_CHARGEBACK_REQUESTED')).toBe(200)
    expect(await state()).toBe('readOnly')
    expect(db.subscriptions[0].status).toBe('INACTIVE')
    const after = await read(ana.uid)
    payment.status = 'AWAITING_CHARGEBACK_REVERSAL'
    expect(await refunded(payment, 'PAYMENT_AWAITING_CHARGEBACK_REVERSAL')).toBe(200)
    // Depois da disputa vencida, o Asaas manda o aviso de pagamento outra vez
    Object.assign(payment, { status: 'RECEIVED', chargeback: { status: 'REVERSED', disputeStartDate: today } })
    expect(await notify(payment)).toBe(200)
    expect(await read(ana.uid)).toEqual(after)

    // O suporte devolve à mão, e um aviso velho da contestação não tira de novo
    const back = Timestamp.fromDate(DUE_END)
    await account({ pagoAte: back })
    expect(await refunded(payment, 'PAYMENT_CHARGEBACK_REQUESTED')).toBe(200)
    expect(await until(ana.uid)).toBe(DUE_END.toISOString())
  })

  it('conta sem vencimento não muda com o estorno, nem a assinatura dela', async () => {
    const payment = await subscribeAndPay()
    await account({ pagoAte: null })
    const before = await read(ana.uid)
    expect(await refunded(refund(payment))).toBe(200)
    expect(await read(ana.uid)).toEqual(before)
    expect(db.subscriptions[0].status).toBe('ACTIVE')
  })

  it('assinatura nova, paga depois do estorno, libera de novo, e o aviso velho não tira esse acesso', async () => {
    const payment = await subscribeAndPay({}, yesterday)
    expect(await refunded(refund(payment, { day: yesterday }))).toBe(200)
    expect(await state()).toBe('readOnly')
    await subscribeAndPay({ forma: 'cartao' })
    expect(await state()).toBe('active')
    await assertSucceeds(write())
    const after = await read(ana.uid)
    expect(await refunded(payment)).toBe(200)
    expect(await read(ana.uid)).toEqual(after)
    expect(db.subscriptions.map(s => s.status)).toEqual(['INACTIVE', 'ACTIVE'])
  })

  it('o segundo aviso do cartão de um mês antigo não devolve o acesso que um estorno tirou', async () => {
    const old = await subscribeAndPay({ forma: 'cartao' }, yesterday)
    const renewal = pay(db.charge(db.subscriptions[0], today), today)
    await notify(renewal)
    expect(await refunded(refund(renewal))).toBe(200)
    const after = await until(ana.uid)
    expect(await state()).toBe('readOnly')
    expect(await notify(old)).toBe(200)
    expect(await until(ana.uid)).toBe(after)
  })

  it('o que não tem conserto não para a fila; o Asaas fora do ar no meio do estorno, sim, até dar certo', async () => {
    const payment = await subscribeAndPay()
    const before = await read(ana.uid)
    // Assinatura que não é de um plano do app, ou que o Asaas não acha
    const [sub] = db.subscriptions
    Object.assign(sub, { cycle: 'WEEKLY' })
    expect(await notify(payment)).toBe(200)
    db.subscriptions = []
    expect(await notify(payment)).toBe(200)
    db.subscriptions = [Object.assign(sub, { cycle: 'YEARLY' })]
    // Vencimento além do que as regras aceitam
    const far = { ...payment, id: 'longe', dueDate: new Date(Date.now() + 600 * DAY).toISOString().slice(0, 10) }
    db.payments.push(far)
    expect(await notify(far)).toBe(200)
    // As regras recusaram: o dono fica sabendo, com a cobrança
    expect(sent.map(m => m.subject)).toEqual(['Aviso do Asaas não processado'])
    expect(sent[0].text).toContain('Cobrança no Asaas: longe')
    sent.length = 0
    // Referência que não é de uma conta
    db.payments.push({ ...payment, id: 'outra', externalReference: 'pedido/5' })
    expect(await notify({ id: 'outra' })).toBe(200)
    expect(await refunded(refund({ ...payment, id: 'outra' }))).toBe(200)
    expect(await read(ana.uid)).toEqual(before)

    refund(payment)
    db.failOn = 'DELETE /subscriptions'
    expect(await refunded(payment)).toBe(500)
    db.failOn = ''
    expect(await refunded(payment)).toBe(200)
    expect([await state(), sub.status]).toEqual(['readOnly', 'INACTIVE'])
    // O aviso que voltou não manda outro e-mail
    expect(sent).toHaveLength(1)
  })

  it('preço combinado menor que o mínimo do Asaas explica o motivo e não cria assinatura', async () => {
    await account({ precoMensal: 5 })
    const { status, body } = await call(ana, 'POST', order)
    expect([status, body.erro]).toEqual([400, 'O preço combinado é menor que R$ 10,00, o mínimo para cobrar. Fale com o suporte.'])
    expect(db.calls).toEqual([])
  })

  it('cobrança de fora do app é ignorada, e com o Asaas fora do ar o aviso volta depois', async () => {
    db.payments.push({ id: 'manual', status: 'RECEIVED', subscription: null, externalReference: null })
    expect(await notify({ id: 'manual' })).toBe(200)
    expect(await notify({ id: 'nao-existe' })).toBe(200)
    expect(await notify({ id: 5 })).toBe(200)
    db.down = true
    expect(await notify({ id: 'manual' })).toBe(500)
    const { status, body } = await call(ana)
    expect([status, body.erro]).toEqual([500, 'A cobrança não respondeu. Tente de novo daqui a pouco.'])
  })
})
