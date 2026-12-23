/**
 * E-mail de cadastro novo (cobranca/cadastro.mjs), com as regras do Firestore e o login de verdade (emulador).
 * O envio é de mentira: guarda o que seria mandado.
 */
import { readFileSync } from 'node:fs'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, setDoc, Timestamp } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { JANELA_MIN } from '../cobranca/cadastro.mjs'
import servidor from '../cobranca/servidor.mjs'

const AUTH = 'http://127.0.0.1:9095/identitytoolkit.googleapis.com'

describe('aviso de cadastro novo', () => {
  let rules, env, sent
  const quiet = [vi.spyOn(console, 'log').mockImplementation(() => {}), vi.spyOn(console, 'error').mockImplementation(() => {})]

  const signUp = async email => {
    const response = await fetch(`${AUTH}/v1/accounts:signUp?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'senha-local-1', returnSecureToken: true }) })
    const { localId, idToken } = await response.json()
    return { uid: localId, token: idToken, email }
  }
  const asAdmin = fn => rules.withSecurityRulesDisabled(ctx => fn(ctx.firestore()))
  /** O pedido como o app grava (as regras do create já têm testes próprios). */
  const request = (who, change = {}) => asAdmin(f => setDoc(doc(f, `signupRequests/${who.uid}`), {
    nome: 'Ana Exemplo', email: who.email, whatsapp: '11999999999', negocio: 'Studio Exemplo', type: 'estetica',
    termos: '2026-12-01', status: 'pendente', createdAt: Timestamp.now(), ...change,
  }))
  const notify = async (token, change) => (await servidor.fetch(new Request('https://cobranca.exemplo.com.br/cadastro', {
    method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {},
  }), { ...env, ...change })).status

  beforeAll(async () => {
    rules = await initializeTestEnvironment({ projectId: 'demo-cobranca', firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 } })
    env = {
      FIREBASE_PROJECT_ID: 'demo-cobranca', FIREBASE_API_KEY: 'x', APP_ORIGIN: 'https://app.exemplo.com.br',
      ASAAS_KEY: '$aact_hmlg_exemplo', ASAAS_WEBHOOK_TOKEN: 'segredo-dos-avisos-com-mais-de-32-letras',
      BILLING_EMAIL: 'cobranca@exemplo.com', BILLING_PASSWORD: 'x',
      FIREBASE_AUTH_URL: AUTH, FIRESTORE_URL: 'http://127.0.0.1:8085',
      AVISO_EMAIL: 'dono@exemplo.com',
      EMAIL_AVISO: { send: async message => { sent.push(message); return { messageId: 'x' } } },
    }
  })
  afterAll(async () => { quiet.forEach(spy => spy.mockRestore()); await rules.cleanup() })
  beforeEach(() => { sent = [] })

  it('manda um e-mail com nome, negócio, tipo, e-mail e o link da aprovação, sem o WhatsApp', async () => {
    const ana = await signUp(`ana-${Date.now()}@exemplo.com`)
    await request(ana)
    expect(await notify(ana.token)).toBe(200)
    expect(sent).toHaveLength(1)
    const [message] = sent
    expect(message.to).toBe('dono@exemplo.com')
    expect(message.from).toEqual({ email: 'avisos@meubrush.com.br', name: 'Blush' })
    expect(message.subject).toBe('Cadastro novo no Blush: Ana Exemplo')
    expect(message.text).toContain('Negócio: Studio Exemplo (Estética)')
    expect(message.text).toContain(`E-mail: ${ana.email}`)
    expect(message.text).toContain('https://app.exemplo.com.br/dashboard')
    expect(message.text).not.toContain('99999')
    expect(message.html).toBeUndefined()
  })

  it('não avisa sem pedido, com pedido antigo, já analisado ou sem login', async () => {
    const bia = await signUp(`bia-${Date.now()}@exemplo.com`)
    expect(await notify(bia.token)).toBe(200)
    await request(bia, { createdAt: Timestamp.fromMillis(Date.now() - (JANELA_MIN + 1) * 60_000) })
    expect(await notify(bia.token)).toBe(200)
    await request(bia, { status: 'recusado' })
    expect(await notify(bia.token)).toBe(200)
    expect(await notify('')).toBe(401)
    expect(sent).toHaveLength(0)
  })

  it('pedido de outra conta não serve: o token só lê o próprio pedido', async () => {
    const [carla, intrusa] = await Promise.all([signUp(`carla-${Date.now()}@exemplo.com`), signUp(`intrusa-${Date.now()}@exemplo.com`)])
    await request(carla)
    expect(await notify(intrusa.token)).toBe(200)
    expect(sent).toHaveLength(0)
  })

  it('sem o segredo ou sem o envio configurado, não faz nada e responde 200', async () => {
    const dani = await signUp(`dani-${Date.now()}@exemplo.com`)
    await request(dani)
    expect(await notify(dani.token, { AVISO_EMAIL: '' })).toBe(200)
    expect(await notify(dani.token, { EMAIL_AVISO: undefined })).toBe(200)
    expect(sent).toHaveLength(0)
  })

  it('chamar de novo não manda outro e-mail para a mesma conta', async () => {
    const saved = new Map()
    globalThis.caches = { default: { match: async r => saved.get(r.url), put: async (r, res) => { saved.set(r.url, res) } } }
    try {
      const [fe, gi] = await Promise.all([signUp(`fe-${Date.now()}@exemplo.com`), signUp(`gi-${Date.now()}@exemplo.com`)])
      await Promise.all([request(fe), request(gi)])
      for (const token of [fe.token, fe.token, gi.token, fe.token]) expect(await notify(token)).toBe(200)
      expect(sent.map(m => m.subject)).toHaveLength(2)
    } finally { delete globalThis.caches }
  })

  it('envio que falha não vira erro para o app', async () => {
    const eva = await signUp(`eva-${Date.now()}@exemplo.com`)
    await request(eva)
    const failing = { send: async () => { throw Object.assign(new Error('não verificado'), { code: 'E_RECIPIENT_PLAN_RESTRICTED' }) } }
    expect(await notify(eva.token, { EMAIL_AVISO: failing })).toBe(200)
  })
})
