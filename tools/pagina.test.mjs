/** O servidor das páginas com o login e as regras do Firestore de verdade (emulador). O banco dele é imitado. */
import { readFileSync } from 'node:fs'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, setDoc, Timestamp } from 'firebase/firestore'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { localDb } from '../pagina/banco-local.mjs'
import servidor from '../pagina/servidor.mjs'

const AUTH = 'http://127.0.0.1:9095/identitytoolkit.googleapis.com'

describe('servidor das páginas', () => {
  let rules, env, ana, bia, support
  const signUp = async email => {
    const response = await fetch(`${AUTH}/v1/accounts:signUp?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'senha-local-1', returnSecureToken: true }) })
    const { localId, idToken } = await response.json()
    return { uid: localId, token: idToken }
  }
  /** O login com o app autenticador, como as regras exigem do suporte. O emulador não confere a assinatura. */
  const withCode = who => {
    const [head, payload, signature] = who.token.split('.')
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString())
    claims.firebase = { ...claims.firebase, sign_in_second_factor: 'totp' }
    return { ...who, token: `${head}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.${signature}` }
  }
  const save = (path, data) => rules.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), path), data))
  const call = async (who, method = 'GET', body, space = '') => {
    const response = await servidor.fetch(new Request(`https://teste.workers.dev/api/pagina?espaco=${space}`, {
      method, headers: { Authorization: `Bearer ${who.token}` }, body: body && JSON.stringify(body),
    }), env)
    return { status: response.status, ...await response.json() }
  }
  const visit = async slug => (await servidor.fetch(new Request(`https://teste.workers.dev/${slug}`), env)).status
  const page = { slug: 'ana', name: 'Ana Exemplo', phone: '00900000000' }

  beforeAll(async () => {
    rules = await initializeTestEnvironment({ projectId: 'demo-pagina', firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 } })
    env = { FIREBASE_PROJECT_ID: 'demo-pagina', APP_ORIGIN: 'https://app.exemplo.com.br', FIRESTORE_URL: 'http://127.0.0.1:8085', DB: localDb() }
    const n = Date.now()
    ;[ana, bia, support] = await Promise.all(['ana', 'bia', 'suporte'].map(name => signUp(`${name}-${n}@exemplo.com`)))
    support = withCode(support)
    for (const who of [ana, bia]) await save(`users/${who.uid}`, { role: 'admin', tenantId: who.uid })
    await save(`users/${support.uid}`, { role: 'suporte', nome: 'Suporte' })
  })
  afterAll(() => rules.cleanup())

  it('cada profissional só mexe na própria página, mesmo pedindo outra', async () => {
    expect((await call(ana, 'PUT', page)).status).toBe(200)
    expect(await visit('ana')).toBe(200)
    expect((await call(bia, 'GET', undefined, ana.uid)).pagina).toBeNull()
    expect((await call(bia, 'PUT', page, ana.uid)).status).toBe(409)
    await call(bia, 'DELETE', undefined, ana.uid)
    expect(await visit('ana')).toBe(200)
  })

  it('token de outra pessoa ou alterado é recusado', async () => {
    const [head, , signature] = bia.token.split('.')
    const forged = { token: `${head}.${btoa(JSON.stringify({ user_id: ana.uid }))}.${signature}` }
    expect((await call(forged, 'DELETE')).status).toBeGreaterThanOrEqual(401)
    expect(await visit('ana')).toBe(200)
  })

  it('o suporte só mexe no espaço em que entrou, por até 8 horas', async () => {
    const entered = hours => save(`tenants/${ana.uid}/supportAccess/${support.uid}`, { at: Timestamp.fromMillis(Date.now() - hours * 3_600_000) })
    expect((await call(support, 'DELETE')).status).toBe(403)
    expect((await call(support, 'DELETE', undefined, ana.uid)).status).toBe(403)
    await entered(9)
    expect((await call(support, 'DELETE', undefined, ana.uid)).status).toBe(403)
    await entered(1)
    expect((await call(support, 'GET', undefined, ana.uid)).pagina.slug).toBe('ana')
    expect((await call(support, 'GET', undefined, bia.uid)).status).toBe(403)
    expect((await call(support, 'DELETE', undefined, ana.uid)).pagina.online).toBe(false)
    expect(await visit('ana')).toBe(404)
  })
})
