/**
 * Leitura e gravação em users/{uid}, sempre pelas regras do Firestore: não há chave de
 * administrador aqui. O servidor entra com uma conta própria (role "cobranca"), que só lê esse
 * cadastro e muda o vencimento. Ela não vê clientes, agenda nem Caixa.
 */
import { accessState, readOnlyFrom } from '../frontend/src/lib/domain/subscription.ts'
import { RefusedError, UserError } from './erro.mjs'

const authUrl = env => env.FIREBASE_AUTH_URL ?? 'https://identitytoolkit.googleapis.com'
const docUrl = (env, ...path) =>
  `${env.FIRESTORE_URL ?? 'https://firestore.googleapis.com'}/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${path.map(encodeURIComponent).join('/')}`
const userUrl = (env, uid) => docUrl(env, 'users', uid)

const number = value => (value ? Number(value.doubleValue ?? value.integerValue) : NaN)

function toAccount(uid, { fields = {} }) {
  const paidUntil = fields.pagoAte?.timestampValue
  const monthlyPrice = number(fields.precoMensal)
  return {
    uid,
    role: fields.role?.stringValue,
    tenantId: fields.tenantId?.stringValue ?? '',
    name: fields.nome?.stringValue ?? '',
    email: fields.email?.stringValue ?? '',
    /** null: o acesso não vence, e a conta não paga */
    paidUntil: paidUntil ? new Date(paidUntil) : null,
    /** Preço combinado com o suporte, ou null para o preço normal */
    monthlyPrice: monthlyPrice > 0 ? monthlyPrice : null,
    autoRenew: fields.renovaSozinha?.booleanValue === true,
  }
}

/** UID dentro do token. Quem confere se o token é verdadeiro é o Firestore, na leitura seguinte. */
export function tokenUid(token) {
  try {
    const payload = token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')
    return JSON.parse(atob(payload)).user_id ?? null
  } catch {
    return null
  }
}

/**
 * Cadastro de quem chamou, lido com o token da própria pessoa. O servidor das páginas (pasta pagina/)
 * também usa. canRead diz se as regras deixam essa pessoa ler um documento, que pode nem existir.
 */
export async function callerAccount(env, authorization) {
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : ''
  const uid = tokenUid(token)
  if (!uid) throw new UserError(401, 'Entre de novo na sua conta.')
  const read = url => fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  const response = await read(userUrl(env, uid))
  if (response.status === 401 || response.status === 403) throw new UserError(401, 'Entre de novo na sua conta.')
  if (response.status === 404) throw new UserError(403, 'Esta conta ainda não tem um espaço.')
  if (!response.ok) throw new Error(`Firestore: a leitura da conta respondeu ${response.status}`)
  const canRead = async (...path) => {
    const { ok, status } = await read(docUrl(env, ...path))
    if (!ok && status !== 403 && status !== 404) throw new Error(`Firestore: a conferência do acesso respondeu ${status}`)
    return status !== 403
  }
  return { ...toAccount(uid, await response.json()), canRead }
}

/** Vale por uma hora. O servidor pode reaproveitar entre chamadas. */
let session = { token: '', until: 0, email: '' }

async function billingToken(env) {
  if (session.email === env.BILLING_EMAIL && session.until > Date.now()) return session.token
  const response = await fetch(`${authUrl(env)}/v1/accounts:signInWithPassword?key=${env.FIREBASE_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: env.BILLING_EMAIL, password: env.BILLING_PASSWORD, returnSecureToken: true }),
  })
  if (!response.ok) throw new Error(`Firebase: a conta de cobrança não entrou (${response.status})`)
  const { idToken, expiresIn } = await response.json()
  session = { token: idToken, until: Date.now() + (Number(expiresIn) - 300) * 1000, email: env.BILLING_EMAIL }
  return idToken
}

/** Cadastro de uma conta, lido pela conta de cobrança, ou null se não existe. Serve para os avisos ao dono. */
export async function readAccount(env, uid) {
  const response = await fetch(userUrl(env, uid), { headers: { Authorization: `Bearer ${await billingToken(env)}` } })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Firestore: a leitura para cobrança respondeu ${response.status}`)
  return toAccount(uid, await response.json())
}

const timestamp = date => ({ timestampValue: date.toISOString() })

/**
 * Lê a conta e grava o que `change` devolver, no formato do Firestore. Devolve true se gravou, false
 * se não havia o que mudar, e null se a conta não paga: o suporte liberou, ou ela não é de uma
 * profissional. Se outra gravação entrar no meio, as regras podem recusar, e ele lê de novo uma vez.
 */
async function updateAccount(env, uid, change, retry = true) {
  const headers = { Authorization: `Bearer ${await billingToken(env)}`, 'Content-Type': 'application/json' }
  const current = await fetch(userUrl(env, uid), { headers })
  if (current.status === 404) return null
  if (!current.ok) throw new Error(`Firestore: a leitura para cobrança respondeu ${current.status}`)
  const account = toAccount(uid, await current.json())
  if (account.role !== 'admin' || !account.paidUntil) return null

  const fields = change(account)
  const changed = Object.keys(fields)
  if (changed.length === 0) return false
  // A máscara diz quais campos mudam: sem ela, o resto do cadastro seria apagado
  const mask = changed.map(name => `updateMask.fieldPaths=${name}`).join('&')
  const response = await fetch(`${userUrl(env, uid)}?${mask}&currentDocument.exists=true`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ fields }),
  })
  if (response.ok) return true
  const message = `Firestore: a gravação do vencimento respondeu ${response.status}`
  if (response.status !== 403) throw new Error(message)
  if (retry) return updateAccount(env, uid, change, false)
  throw new RefusedError(message)
}

/** Aumenta o vencimento e guarda se a renovação é automática. Sem paidUntil, muda só a renovação. */
export const saveAccess = (env, uid, { paidUntil, autoRenew }) => updateAccount(env, uid, account => ({
  ...(autoRenew !== account.autoRenew && { renovaSozinha: { booleanValue: autoRenew } }),
  ...(paidUntil > account.paidUntil && { pagoAte: timestamp(paidUntil) }),
}))

/** Deixa a conta só para consulta na hora. Se ela já está, não mexe no vencimento. */
export const endAccess = (env, uid, now) => updateAccount(env, uid, account => {
  const open = accessState(account.paidUntil, now) !== 'readOnly'
  return {
    ...((open || account.autoRenew) && { renovaSozinha: { booleanValue: false } }),
    ...(open && { pagoAte: timestamp(readOnlyFrom(now)) }),
  }
})
