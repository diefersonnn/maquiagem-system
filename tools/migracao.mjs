/**
 * Regras e passos da migração: copia um arquivo de "Baixar backup" para o espaço de uma conta.
 *
 * A origem é sempre o arquivo: nada aqui se conecta ao banco de onde ele saiu.
 * No destino, só cria documentos (create), nunca altera nem apaga.
 *
 * Também restaura um espaço que já está em uso (restore): recria só o que falta, sem tocar no resto.
 */
import { FieldValue, GeoPoint, Timestamp } from 'firebase-admin/firestore'

/** Mesma lista de frontend/src/lib/domain/tenant.ts (há um teste que confere). */
export const COLLECTIONS = ['clients', 'appointments', 'financials', 'inventory', 'services', 'paymentMethods', 'settings', 'blocks', 'packages']

/** Coleções que vieram depois: um backup antigo pode não ter. */
const NEWER = ['blocks', 'packages']
export const TENANT_TYPES = ['maquiagem', 'estetica']

/** Banco de antes dos espaços: nunca é destino, fica intacto como cópia de segurança. */
export const LEGACY_PROJECT = 'amaquiagem-system'
export const TEST_PROJECT = 'blush-testes'

const BATCH_SIZE = 400
/** O plano grátis permite 20 mil gravações por dia no projeto inteiro. */
export const MAX_DOCS = 15_000

// ─── Arquivo de backup ───────────────────────────────────────────────────────

/** Desfaz a marcação "__type" criada pelo serializeValue de frontend/src/lib/backup.ts. */
export function decodeValue(value) {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(decodeValue)
  switch (value.__type) {
    case undefined: return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decodeValue(v)]))
    case 'timestamp': return new Timestamp(value.seconds, value.nanoseconds)
    case 'number': return Number(value.value) // NaN e infinito, que o JSON não guarda
    case 'geopoint': return new GeoPoint(value.latitude, value.longitude)
    case 'bytes': return Buffer.from(value.base64, 'base64')
    default: throw new Error(`Tipo que a migração não sabe copiar: ${value.__type}`)
  }
}

/** Confere o arquivo e devolve os documentos prontos para gravar: { projectId, exportedAt, docs }. */
export function readBackup(json) {
  if (json?.format !== 'blush-firestore-backup' || json.version !== 1) {
    throw new Error('Este arquivo não é um backup do Blush.')
  }
  const unknown = Object.keys(json.collections).filter(name => !COLLECTIONS.includes(name))
  if (unknown.length > 0) throw new Error(`O backup tem coleções que a migração não conhece: ${unknown.join(', ')}`)

  const docs = {}
  for (const name of COLLECTIONS) {
    const entries = Object.entries(json.collections[name] ?? {})
    const missing = NEWER.includes(name) && json.collections[name] === undefined && json.counts?.[name] === undefined
    if (!missing && entries.length !== json.counts?.[name]) {
      throw new Error(`Backup incompleto: ${name} tem ${entries.length} registros e deveria ter ${json.counts?.[name]}.`)
    }
    docs[name] = new Map(entries.map(([id, data]) => [id, decodeValue(data)]))
  }
  return { projectId: json.projectId, tenantId: json.tenantId ?? null, exportedAt: new Date(json.exportedAt), docs }
}

export function countDocs(docs) {
  return COLLECTIONS.reduce((sum, name) => sum + docs[name].size, 0)
}

const number = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const total = list => Math.round(list.reduce((sum, d) => sum + number(d.value), 0) * 100) / 100

/** Números para conferir com as telas do app antes e depois. */
export function summarize(docs) {
  const financials = [...docs.financials.values()]
  const byStatus = {}
  for (const apt of docs.appointments.values()) byStatus[apt.status] = (byStatus[apt.status] ?? 0) + 1
  return {
    counts: Object.fromEntries(COLLECTIONS.map(name => [name, docs[name].size])),
    byStatus,
    income: total(financials.filter(f => f.type !== 'EXPENSE')),
    expense: total(financials.filter(f => f.type === 'EXPENSE')),
  }
}

const LINKS = [
  ['appointments', 'clientId', 'clients'],
  ['appointments', 'serviceId', 'services'],
  ['appointments', 'paymentMethodId', 'paymentMethods'],
  ['financials', 'clientId', 'clients'],
  ['financials', 'appointmentId', 'appointments'],
  ['financials', 'inventoryId', 'inventory'],
  ['financials', 'paymentMethodId', 'paymentMethods'],
  ['inventory', 'financialId', 'financials'],
]

/** Registros que apontam para algo já apagado. São copiados como estão: o app já sabe mostrar. */
export function brokenLinks(docs) {
  return LINKS
    .map(([from, field, to]) => ({
      from, field, to,
      ids: [...docs[from]].filter(([, d]) => d[field] && !docs[to].has(d[field])).map(([id]) => id),
    }))
    .filter(link => link.ids.length > 0)
}

// ─── Travas ──────────────────────────────────────────────────────────────────

const isEmulator = project => project.startsWith('demo-')
const isFictional = project => project === TEST_PROJECT || isEmulator(project)

/** Motivo para recusar o destino, ou null se estiver tudo certo. */
export function refusal(sourceProject, targetProject) {
  if (targetProject === LEGACY_PROJECT) {
    return `${LEGACY_PROJECT} é o banco antigo: ele fica como está e nunca recebe gravação.`
  }
  if (isEmulator(targetProject)) return null // só existe neste computador
  if (targetProject === TEST_PROJECT && !isFictional(sourceProject)) {
    return `Este backup veio de ${sourceProject} (dados reais) e o ${TEST_PROJECT} só aceita dados fictícios.`
  }
  if (targetProject !== TEST_PROJECT && isFictional(sourceProject)) {
    return `Este backup tem dados fictícios e ${targetProject} não é um projeto de testes.`
  }
  return null
}

// ─── Comparação ──────────────────────────────────────────────────────────────

export function sameValue(a, b) {
  if (a === b || (Number.isNaN(a) && Number.isNaN(b))) return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
  if (typeof a.isEqual === 'function') return a.constructor === b.constructor && a.isEqual(b)
  if (Buffer.isBuffer(a)) return Buffer.isBuffer(b) && a.equals(b)
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && sameValue(a[k], b[k]))
}

/** Documento por documento: o que falta, o que está diferente e o que sobra no destino. */
export function compare(source, target) {
  const result = { same: 0, missing: [], different: [], extra: [] }
  for (const name of COLLECTIONS) {
    for (const [id, data] of source[name]) {
      const found = target[name].get(id)
      if (found === undefined) result.missing.push({ name, id })
      else if (sameValue(data, found)) result.same++
      else result.different.push({ name, id })
    }
    for (const id of target[name].keys()) if (!source[name].has(id)) result.extra.push({ name, id })
  }
  return result
}

// ─── Destino ─────────────────────────────────────────────────────────────────

/** O id do espaço é o UID da conta dona: repetir a migração nunca cria um segundo espaço. */
export async function readTarget(db, uid) {
  const tenant = db.doc(`tenants/${uid}`)
  const [userSnap, tenantSnap, ...snaps] = await Promise.all([
    db.doc(`users/${uid}`).get(),
    tenant.get(),
    ...COLLECTIONS.map(name => tenant.collection(name).get()),
  ])
  return {
    user: userSnap.data() ?? null,
    tenant: tenantSnap.data() ?? null,
    docs: Object.fromEntries(COLLECTIONS.map((name, i) => [name, new Map(snaps[i].docs.map(d => [d.id, d.data()]))])),
  }
}

/**
 * O que fazer com o destino:
 * - copy: criar o que falta e liberar a conta;
 * - done: a conta já foi liberada, então nada mais é gravado (ela pode já estar usando o app);
 * - blocked: há algo ali que não veio deste backup.
 */
export function decide(backup, target, uid) {
  const diff = compare(backup.docs, target.docs)
  if (target.user) {
    return target.user.tenantId === uid
      ? { action: 'done', diff }
      : { action: 'blocked', diff, reason: 'A conta já está ligada a outro espaço.' }
  }
  if (target.tenant) return { action: 'blocked', diff, reason: 'O espaço já existe, mas a conta não está ligada a ele.' }
  if (diff.different.length > 0 || diff.extra.length > 0) {
    return { action: 'blocked', diff, reason: 'O espaço já tem dados que não vieram deste backup.' }
  }
  return { action: 'copy', diff }
}

/** Cria os documentos que faltam, com os mesmos ids. create() falha se o documento já existir. */
export async function copyDocs(db, uid, docs, missing, onProgress = () => {}) {
  for (let i = 0; i < missing.length; i += BATCH_SIZE) {
    const batch = db.batch()
    const slice = missing.slice(i, i + BATCH_SIZE)
    for (const { name, id } of slice) batch.create(db.doc(`tenants/${uid}/${name}/${id}`), docs[name].get(id))
    await batch.commit()
    onProgress(i + slice.length, missing.length)
  }
}

/** Último passo: cria o espaço e liga a conta a ele, tudo ou nada. Só aqui a conta ganha acesso. */
export async function releaseAccount(db, uid, { email, name, tenantName, type }) {
  const batch = db.batch()
  batch.create(db.doc(`tenants/${uid}`), { name: tenantName, type, createdAt: FieldValue.serverTimestamp() })
  batch.create(db.doc(`users/${uid}`), { role: 'admin', tenantId: uid, nome: name, email })
  await batch.commit()
}

/** Copia, relê tudo e só libera a conta se cada documento bater com o backup. */
export async function migrate(db, uid, backup, account, onProgress) {
  const decision = decide(backup, await readTarget(db, uid), uid)
  if (decision.action !== 'copy') return decision
  await copyDocs(db, uid, backup.docs, decision.diff.missing, onProgress)

  const diff = compare(backup.docs, (await readTarget(db, uid)).docs)
  if (diff.missing.length + diff.different.length + diff.extra.length > 0) {
    return { action: 'blocked', diff, reason: 'A cópia não bateu com o backup. A conta NÃO foi liberada.' }
  }
  await releaseAccount(db, uid, account)
  return { action: 'copied', diff }
}

// ─── Restauração num espaço em uso ───────────────────────────────────────────

/**
 * Para um espaço já liberado: o que o backup tem e o espaço perdeu. Nunca sobrescreve: o que mudou
 * depois do backup fica como está, e o que foi criado depois também.
 */
export function decideRestore(backup, target, uid) {
  const diff = compare(backup.docs, target.docs)
  if (!target.user || target.user.tenantId !== uid || !target.tenant) {
    return { action: 'blocked', diff, reason: 'Esta conta ainda não tem espaço liberado. Use a migração normal, sem --restaurar.' }
  }
  if (backup.tenantId && backup.tenantId !== uid) {
    return { action: 'blocked', diff, reason: `Este backup é do espaço ${backup.tenantId}, e não de ${uid}.` }
  }
  return { action: diff.missing.length > 0 ? 'restore' : 'nothing', diff }
}

/** Recria o que falta e confere de novo. Os documentos diferentes ou a mais continuam como estão. */
export async function restore(db, uid, backup, onProgress) {
  const decision = decideRestore(backup, await readTarget(db, uid), uid)
  if (decision.action !== 'restore') return decision
  await copyDocs(db, uid, backup.docs, decision.diff.missing, onProgress)
  const diff = compare(backup.docs, (await readTarget(db, uid)).docs)
  if (diff.missing.length > 0) return { action: 'blocked', diff, reason: 'Alguns registros não foram recriados. Rode de novo.' }
  return { action: 'restored', diff, created: decision.diff.missing.length }
}
