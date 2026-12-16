// O que não precisa de banco. O caminho inteiro, com as regras do Firestore, está em tools/cobranca.test.mjs
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { asaasUrl, configProblem, REQUIRED_VARS } from './config.mjs'
import servidor from './servidor.mjs'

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

test('aviso sem o segredo certo é recusado sem consultar nada', async () => {
  noNetwork()
  for (const token of [undefined, '', 'errado', env.ASAAS_KEY]) {
    const response = await call('/asaas', { method: 'POST', body: '{"payment":{"id":"pay_1"}}', headers: token === undefined ? {} : { 'asaas-access-token': token } })
    assert.equal(response.status, 401)
  }
})

test('religa só a nossa fila de avisos, e só se parou', async () => {
  const calls = []
  globalThis.fetch = async (url, { method }) => {
    calls.push(`${method} ${new URL(url).pathname}`)
    return Response.json({ data: [
      { id: 'parada', url: 'https://cobranca.exemplo.com.br/asaas', interrupted: true },
      { id: 'andando', url: 'https://cobranca.exemplo.com.br/asaas', interrupted: false },
      { id: 'outra', url: 'https://outro.exemplo.com/avisos', interrupted: true },
    ] })
  }
  const log = console.log; console.log = () => {}
  await servidor.scheduled({}, env)
  console.log = log
  assert.deepEqual(calls, ['GET /v3/webhooks', 'PUT /v3/webhooks/parada'])
})
