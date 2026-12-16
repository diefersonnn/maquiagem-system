/**
 * O servidor de cobrança inteiro, com as regras do Firestore e o login de verdade (emulador).
 * Só o Asaas é de mentira: responde como a API do sandbox, conferida em 16/12/2026.
 */
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, Timestamp } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import servidor from '../cobranca/servidor.mjs'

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
      : list(db.subscriptions.filter(s => s.status === 'ACTIVE' && s.externalReference === q.get('externalReference')))),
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
    'GET /payments': (_q, _body, id) => db.payments.find(p => p.id === id),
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
    res.writeHead(db.down ? 503 : status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(db.down ? {} : answer ?? (status === 400 ? { errors: [{ description: 'O CPF/CNPJ informado é inválido.' }] } : {})))
  })
  return { db, server }
}

describe('servidor de cobrança', () => {
  const { db, server } = fakeAsaas()
  let rules, env, ana, support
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
  const notify = async (payment, token = SECRET) => (await servidor.fetch(new Request('https://cobranca.exemplo.com.br/asaas', {
    method: 'POST', headers: { 'asaas-access-token': token }, body: JSON.stringify({ id: 'evt', event: 'PAYMENT_RECEIVED', payment: { id: payment.id } }),
  }), env)).status
  const pay = (payment, paidDay) => {
    Object.assign(payment, { status: payment.billingType === 'PIX' ? 'RECEIVED' : 'CONFIRMED', clientPaymentDate: paidDay })
    if (payment.billingType === 'CREDIT_CARD') db.subscriptions.find(s => s.id === payment.subscription).creditCard = { creditCardNumber: '2220' }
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
    }
    await save(billing.uid, { role: 'cobranca' })
    await save(support.uid, { role: 'suporte', nome: 'Suporte' })
  })
  afterAll(async () => { quiet.forEach(spy => spy.mockRestore()); server.close(); await rules.cleanup() })

  const account = change => save(ana.uid, { role: 'admin', tenantId: ana.uid, nome: 'Ana Exemplo', email: 'ana@exemplo.com', pagoAte: Timestamp.fromDate(DUE_END), ...change })
  beforeEach(async () => {
    Object.assign(db, { customers: [], subscriptions: [], payments: [], calls: [], down: false })
    await account()
  })

  it('assina no teste grátis: a cobrança vence no fim do teste, e o pagamento soma um mês', async () => {
    expect((await call(ana)).body).toEqual({ assinatura: null })
    const { status, body } = await call(ana, 'POST', order)
    const [payment] = db.payments
    expect([status, body.link]).toEqual([200, payment.invoiceUrl])
    expect(db.customers[0]).toMatchObject({ name: 'Ana Exemplo', cpfCnpj: '24971563792', externalReference: ana.uid, notificationDisabled: true })
    expect(db.subscriptions[0]).toMatchObject({ billingType: 'PIX', cycle: 'MONTHLY', value: 39.9, nextDueDate: DUE })
    expect((await call(ana)).body.assinatura).toEqual({ plano: 'mensal', forma: 'pix', valor: 39.9, cobranca: { vence: DUE, link: payment.invoiceUrl } })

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
    expect(db.subscriptions[0]).toMatchObject({ billingType: 'CREDIT_CARD', cycle: 'YEARLY', value: 418.8 })
    await notify(pay(db.payments[0], new Date().toISOString().slice(0, 10)))
    expect((await read(ana.uid)).renovaSozinha).toBe(true)
    const paidUntil = await until(ana.uid)
    expect((await call(ana, 'DELETE')).status).toBe(200)
    expect((await call(ana)).body).toEqual({ assinatura: null })
    expect(await read(ana.uid)).toMatchObject({ renovaSozinha: false })
    expect(await until(ana.uid)).toBe(paidUntil)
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
