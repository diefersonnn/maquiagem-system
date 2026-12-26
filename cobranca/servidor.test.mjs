// O que não precisa de banco. O caminho inteiro, com as regras do Firestore, está em tools/cobranca.test.mjs
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { asaasUrl, configProblem, REQUIRED_VARS } from './config.mjs'
import { mensagemLembrete } from './lembrete.mjs'
import { acimaDoPreco, baixarPrecos } from './precos.mjs'
import servidor from './servidor.mjs'
import { endedLater, isPaid, isReversed, paidAgain, reversalDay } from './situacao.mjs'

const env = {
  FIREBASE_PROJECT_ID: 'projeto-de-teste',
  FIREBASE_API_KEY: 'x',
  APP_ORIGIN: 'https://app.exemplo.com.br',
  ASAAS_KEY: '$aact_hmlg_exemplo',
  ASAAS_WEBHOOK_TOKEN: 'segredo-dos-avisos-com-mais-de-32-letras',
  BILLING_EMAIL: 'cobranca@exemplo.com',
  BILLING_PASSWORD: 'x',
}
const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })
const noNetwork = () => { globalThis.fetch = async url => assert.fail(`não devia chamar ${url}`) }
/** Silencia o registro e devolve a resposta de um aviso. */
async function notify(body) {
  const { log, error } = console
  console.log = console.error = () => {}
  try {
    return await call('/asaas', { method: 'POST', headers: { 'asaas-access-token': env.ASAAS_WEBHOOK_TOKEN }, body: typeof body === 'string' ? body : JSON.stringify(body) })
  } finally { Object.assign(console, { log, error }) }
}
const call = (path, init, change) => servidor.fetch(new Request(`https://cobranca.exemplo.com.br${path}`, init), { ...env, ...change })

test('só funciona com todas as variáveis', () => {
  assert.equal(configProblem(env), null)
  for (const name of REQUIRED_VARS) assert.match(configProblem({ ...env, [name]: ' ' }), new RegExp(name))
  assert.match(configProblem({ ...env, ASAAS_WEBHOOK_TOKEN: 'curto' }), /32/)
  assert.match(configProblem({ ...env, ASAAS_KEY: 'outra' }), /não parece/)
})

test('nunca mistura cobrança de verdade com o banco de testes, nem o contrário', () => {
  const real = { ASAAS_KEY: '$aact_prod_exemplo' }, bank = { FIREBASE_PROJECT_ID: 'blush-producao' }
  assert.match(configProblem({ ...env, ...real }), /de produção/)
  assert.match(configProblem({ ...env, ...bank }), /do sandbox/)
  assert.equal(configProblem({ ...env, ...real, ...bank }), null)
  assert.match(asaasUrl({ ...env, ...real }), /^https:\/\/api\.asaas\.com/)
  assert.match(asaasUrl(env), /^https:\/\/api-sandbox\.asaas\.com/)
})

test('configuração errada responde 500, sem dizer o motivo', async () => {
  noNetwork()
  const log = console.error; console.error = () => {}
  const response = await call('/assinatura', {}, { ASAAS_KEY: '' })
  console.error = log
  assert.equal(response.status, 500)
  assert.doesNotMatch(await response.text(), /ASAAS/)
})

test('saúde: ok com as variáveis certas, sem consultar nada, e 500 sem elas', async () => {
  noNetwork()
  const ok = await call('/saude')
  assert.equal(ok.status, 200)
  assert.deepEqual(await ok.json(), { ok: true })
  const log = console.error; console.error = () => {}
  const wrong = await call('/saude', {}, { ASAAS_KEY: '' })
  console.error = log
  assert.equal(wrong.status, 500)
  assert.doesNotMatch(await wrong.text(), /ASAAS/)
})

test('só o app pode chamar pelo navegador', async () => {
  noNetwork()
  const response = await call('/assinatura', { method: 'OPTIONS', headers: { Origin: 'https://outro.exemplo.com' } })
  assert.equal(response.status, 204)
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), env.APP_ORIGIN)
})

test('endereço desconhecido, sem login ou com token inventado não chega ao Asaas', async () => {
  noNetwork()
  assert.equal((await call('/')).status, 404)
  assert.equal((await call('/assinatura', { method: 'PUT' })).status, 404)
  assert.equal((await call('/asaas')).status, 404)
  for (const Authorization of ['', 'Bearer', 'Bearer x', 'Bearer a.b.c', `Bearer a.${btoa('{}')}.c`]) {
    assert.equal((await call('/assinatura', { headers: { Authorization } })).status, 401)
  }
})

test('aviso de cadastro: sem login não lê nada, e token que o Firestore recusa não manda e-mail', async () => {
  noNetwork()
  const sent = []
  const mail = { AVISO_EMAIL: 'dono@exemplo.com', EMAIL_AVISO: { send: async m => sent.push(m) } }
  for (const Authorization of ['', 'Bearer', 'Bearer x']) {
    assert.equal((await call('/cadastro', { method: 'POST', headers: { Authorization } }, mail)).status, 401)
  }
  const fake = `Bearer a.${btoa(JSON.stringify({ user_id: 'u1' }))}.c`
  globalThis.fetch = async () => new Response('{}', { status: 401 })
  assert.equal((await call('/cadastro', { method: 'POST', headers: { Authorization: fake } }, mail)).status, 401)
  assert.equal(sent.length, 0)
})

test('aviso sem o segredo certo é recusado sem consultar nada', async () => {
  noNetwork()
  for (const token of [undefined, '', 'errado', env.ASAAS_KEY]) {
    const response = await call('/asaas', { method: 'POST', body: '{"payment":{"id":"pay_1"}}', headers: token === undefined ? {} : { 'asaas-access-token': token } })
    assert.equal(response.status, 401)
  }
})

test('aviso que não interessa responde 200 sem consultar nada', async () => {
  noNetwork()
  const payment = { id: 'pay_1' }
  for (const event of ['PAYMENT_REFUND_IN_PROGRESS', 'PAYMENT_REFUND_DENIED', 'PAYMENT_CHARGEBACK_DISPUTE', 'PAYMENT_AWAITING_CHARGEBACK_REVERSAL', 'PAYMENT_CREATED', 'EVENTO_NOVO', undefined, 5]) {
    assert.equal((await notify({ event, payment })).status, 200)
  }
  for (const body of ['', 'não é JSON', 'null', '[]', '{"event":"PAYMENT_REFUNDED"}', '{"event":"PAYMENT_REFUNDED","payment":{"id":5}}']) {
    assert.equal((await notify(body)).status, 200)
  }
})

test('estorno que o Asaas não confirma, ou que ele nem reconhece, responde 200 sem gravar', async () => {
  const charge = { id: 'pay_1', subscription: 'sub_1', externalReference: 'ana', status: 'RECEIVED', refunds: [{ status: 'PENDING', value: 10 }] }
  const answers = [Response.json(charge), Response.json({ errors: [{ description: 'Cobrança inválida.' }] }, { status: 400 }), Response.json({}, { status: 404 })]
  for (const answer of answers) {
    const calls = []
    globalThis.fetch = async url => { calls.push(new URL(url).pathname); return answer }
    assert.equal((await notify({ event: 'PAYMENT_REFUNDED', payment: { id: 'pay_1' } })).status, 200)
    assert.deepEqual(calls, ['/v3/payments/pay_1'])
  }
})

test('aviso que não tem conserto avisa o dono, com a cobrança e o motivo', async () => {
  const sent = []
  const mail = { AVISO_EMAIL: 'dono@exemplo.com', EMAIL_AVISO: { send: async m => sent.push(m) } }
  globalThis.fetch = async () => Response.json({ errors: [{ description: 'Cobrança inválida.' }] }, { status: 400 })
  const { error } = console
  console.error = () => {}
  try {
    const response = await call('/asaas', { method: 'POST', headers: { 'asaas-access-token': env.ASAAS_WEBHOOK_TOKEN }, body: JSON.stringify({ event: 'PAYMENT_RECEIVED', payment: { id: 'pay_9' } }) }, mail)
    assert.equal(response.status, 200)
  } finally { console.error = error }
  assert.equal(sent.length, 1)
  assert.equal(sent[0].subject, 'Aviso do Asaas não processado')
  assert.match(sent[0].text, /pay_9/)
  assert.match(sent[0].text, /PAYMENT_RECEIVED/)
  assert.match(sent[0].text, /Cobrança inválida\./)
})

test('com o Asaas fora do ar, o aviso volta depois', async () => {
  globalThis.fetch = async () => Response.json({}, { status: 503 })
  assert.equal((await notify({ event: 'PAYMENT_REFUNDED', payment: { id: 'pay_1' } })).status, 500)
})

test('só o estorno concluído e a contestação aberta tiram o acesso, e nenhum dos dois volta a valer como pago', () => {
  const refund = status => ({ status, value: 10, dateCreated: '2027-01-10 09:00:00' })
  const states = (...charges) => charges.map(c => [isPaid(c), isReversed(c)])
  assert.deepEqual(states({ status: 'RECEIVED' }, { status: 'CONFIRMED', refunds: null, chargeback: null }, { status: 'PENDING' }), [[true, false], [true, false], [false, false]])
  for (const status of ['PENDING', 'CANCELLED', 'AWAITING_CRITICAL_ACTION_AUTHORIZATION']) {
    assert.deepEqual(states({ status: 'RECEIVED', refunds: [refund(status)] }), [[true, false]])
  }
  assert.deepEqual(states({ status: 'REFUND_IN_PROGRESS' }, { status: 'REFUNDED' }, { status: 'RECEIVED', refunds: [refund('CANCELLED'), refund('DONE')] }), [[false, false], [false, true], [false, true]])
  assert.deepEqual(states({ status: 'CHARGEBACK_REQUESTED' }, { status: 'CHARGEBACK_DISPUTE' }, { status: 'AWAITING_CHARGEBACK_REVERSAL' }), [[false, true], [false, true], [false, false]])
  assert.deepEqual(states({ status: 'RECEIVED', chargeback: { status: 'REVERSED' } }), [[false, false]])
})

test('a devolução vale para o que foi pago até o dia dela, e não para uma assinatura nova', () => {
  const paid = (subscription, clientPaymentDate) => ({ subscription, clientPaymentDate, status: 'RECEIVED' })
  const reversed = { ...paid('a', '2027-01-05'), status: 'REFUNDED', refunds: [{ status: 'DONE', dateCreated: '2027-01-08 10:00:00', effectiveDate: '2027-01-10 10:00:00' }] }
  assert.equal(reversalDay(reversed), '2027-01-10')
  assert.equal(reversalDay({ ...reversed, chargeback: { disputeStartDate: '2027-01-07' } }), '2027-01-07')
  assert.equal(reversalDay(paid('a', '2027-01-05')), '')
  const cases = [[paid('b', '2027-01-11'), true], [paid('b', '2027-01-10'), false], [paid('a', '2027-01-11'), false], [{ ...paid('b', '2027-01-11'), status: 'REFUNDED' }, false]]
  for (const [other, expected] of cases) assert.equal(paidAgain(reversed, [reversed, other]), expected)
  assert.equal(endedLater(paid('c', '2027-01-09'), [reversed]), true)
  assert.equal(endedLater(paid('c', '2027-01-10'), [reversed]), false)
})

test('religa só a nossa fila de avisos, e só se parou', async () => {
  const calls = []
  globalThis.fetch = async (url, { method }) => {
    calls.push(`${method} ${new URL(url).pathname}`)
    if (new URL(url).pathname === '/v3/payments') return Response.json({ data: [] })
    return Response.json({ data: [
      { id: 'parada', url: 'https://cobranca.exemplo.com.br/asaas', interrupted: true },
      { id: 'andando', url: 'https://cobranca.exemplo.com.br/asaas', interrupted: false },
      { id: 'outra', url: 'https://outro.exemplo.com/avisos', interrupted: true },
    ] })
  }
  const sent = []
  const log = console.log; console.log = () => {}
  await servidor.scheduled({}, { ...env, AVISO_EMAIL: 'dono@exemplo.com', EMAIL_AVISO: { send: async m => sent.push(m) } })
  console.log = log
  assert.deepEqual(calls, ['GET /v3/webhooks', 'PUT /v3/webhooks/parada', 'GET /v3/subscriptions', 'GET /v3/payments', 'GET /v3/payments'])
  assert.deepEqual(sent.map(m => m.subject), ['A fila de avisos do Asaas tinha parado'])
})

test('com a fila andando, o dono não recebe nada', async () => {
  globalThis.fetch = async url => Response.json({ data: new URL(url).pathname === '/v3/webhooks' ? [{ id: 'andando', url: 'https://cobranca.exemplo.com.br/asaas', interrupted: false }] : [] })
  const sent = []
  const log = console.log; console.log = () => {}
  await servidor.scheduled({}, { ...env, AVISO_EMAIL: 'dono@exemplo.com', EMAIL_AVISO: { send: async m => sent.push(m) } })
  console.log = log
  assert.equal(sent.length, 0)
})

test('registro de erros: só o formato esperado, só do endereço do app, nada de texto livre', async () => {
  noNetwork()
  const lines = []
  const { log } = console
  console.log = text => lines.push(text)
  try {
    const send = (body, origin = env.APP_ORIGIN) => call('/erro', { method: 'POST', headers: { Origin: origin }, body: JSON.stringify(body) })
    const ok = await send({ tipo: 'TypeError', tela: '/schedule', versao: 'abc123', onde: '/_next/static/chunks/0j3u4.js:1:2345' })
    assert.equal(ok.status, 200)
    await send({ tipo: 'TypeError', tela: '/schedule', mensagem: 'Ana Souza' }) // campo a mais é ignorado
    await send({ tipo: 'Erro com Ana Souza', tela: '/schedule' }) // fora do formato: descartado
    await send({ tipo: 'TypeError', tela: '/clients', onde: 'https://outro.site/x.js:1:2' })
    await send({ tipo: 'TypeError', tela: '/clients' }, 'https://outro.site')
    assert.deepEqual(lines, [
      'Erro no app: TypeError em /schedule (/_next/static/chunks/0j3u4.js:1:2345), versão abc123',
      'Erro no app: TypeError em /schedule, versão ?',
    ])
  } finally { console.log = log }
})

test('lembrete do Pix: só sai com alguém na lista, e traz a mensagem pronta com o link', () => {
  assert.equal(mensagemLembrete([], []), null)
  const ana = { account: { name: 'Ana Souza', email: 'ana@exemplo.com' }, payment: { value: 39.9, dueDate: '2027-01-10', invoiceUrl: 'https://asaas.exemplo/i/1' } }
  const bia = { account: { name: 'Bia', email: 'bia@exemplo.com' }, payment: { value: 34.9, dueDate: '2027-01-06', invoiceUrl: 'https://asaas.exemplo/i/2' } }
  const { assunto, texto } = mensagemLembrete([ana], [bia])
  assert.equal(assunto, 'Lembrete do Pix: 2 pessoas para avisar')
  assert.match(texto, /Ana Souza \(ana@exemplo\.com\), R\$ 39,90, vence em 10\/01\/2027/)
  assert.match(texto, /Oi, Ana! A assinatura do Blush vence em 10\/01\/2027\. Para pagar no Pix: https:\/\/asaas\.exemplo\/i\/1/)
  assert.match(texto, /Bia \(bia@exemplo\.com\), R\$ 34,90, venceu em 06\/01\/2027/)
  assert.equal(mensagemLembrete([ana], []).assunto, 'Lembrete do Pix: 1 pessoa para avisar')
})

test('preço novo: só baixa, só assinatura do app, e respeita o preço combinado', async () => {
  const sub = (id, cycle, value) => ({ id, cycle, value, externalReference: id })
  assert.equal(acimaDoPreco(sub('a', 'MONTHLY', 39.9)), true)
  assert.equal(acimaDoPreco(sub('a', 'YEARLY', 418.8)), true)
  assert.equal(acimaDoPreco(sub('a', 'MONTHLY', 34.9)), false)
  assert.equal(acimaDoPreco(sub('a', 'MONTHLY', 25)), false)
  assert.equal(acimaDoPreco(sub('a', 'WEEKLY', 99)), false)
  assert.equal(acimaDoPreco({ ...sub('a', 'MONTHLY', 39.9), externalReference: null }), false)

  const doc = (precoMensal) => ({ fields: {
    role: { stringValue: 'admin' }, nome: { stringValue: 'Ana' }, email: { stringValue: 'ana@exemplo.com' },
    pagoAte: { timestampValue: '2027-01-10T02:59:59Z' }, ...(precoMensal && { precoMensal: { doubleValue: precoMensal } }),
  } })
  const accounts = { mensal: doc(), anual: doc(), combinado: doc(39.9) }
  const pages = [
    { data: [sub('mensal', 'MONTHLY', 39.9), sub('combinado', 'MONTHLY', 39.9), sub('novo', 'MONTHLY', 34.9)], hasMore: true },
    { data: [sub('anual', 'YEARLY', 418.8)], hasMore: false },
  ]
  const updates = []
  globalThis.fetch = async (url, init = {}) => {
    const { pathname, searchParams } = new URL(url)
    if (pathname.endsWith('accounts:signInWithPassword')) return Response.json({ idToken: 't', expiresIn: '3600' })
    if (pathname.includes('/documents/users/')) return Response.json(accounts[pathname.split('/').pop()])
    if (pathname === '/v3/subscriptions') return Response.json(pages[Number(searchParams.get('offset')) / 100])
    if (init.method === 'PUT') { updates.push([pathname, JSON.parse(init.body)]); return Response.json({}) }
    return assert.fail(`não devia chamar ${url}`)
  }
  const sent = []
  const log = console.log; console.log = () => {}
  const count = await baixarPrecos({ ...env, AVISO_EMAIL: 'dono@exemplo.com', EMAIL_AVISO: { send: async m => sent.push(m) } })
  console.log = log
  assert.equal(count, 2)
  assert.deepEqual(updates, [
    ['/v3/subscriptions/mensal', { value: 34.9, updatePendingPayments: true }],
    ['/v3/subscriptions/anual', { value: 358.8, updatePendingPayments: true }],
  ])
  assert.match(sent[0].text, /de R\$ 39,90 para R\$ 34,90/)
  assert.match(sent[0].text, /de R\$ 418,80 para R\$ 358,80/)
})
