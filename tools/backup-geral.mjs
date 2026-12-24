/**
 * Backup do banco inteiro, para rodar no computador do dono com a chave da conta de serviço.
 * SOMENTE LEITURA: nada aqui grava, altera ou apaga no banco.
 *
 * Cada espaço vira um arquivo no mesmo formato do "Baixar backup" do app, que o migrar.mjs sabe
 * restaurar. As contas (users), os pedidos de cadastro (signupRequests), os documentos dos espaços e
 * o histórico de entradas do suporte vão para contas.json.
 */
import { DocumentReference, GeoPoint, Timestamp } from 'firebase-admin/firestore'
import { COLLECTIONS } from './migracao.mjs'

/** Sobra da cota grátis de 50 mil leituras por dia, para o app continuar funcionando no mesmo dia. */
export const MAX_READS = 30_000

/** Mesma marcação "__type" do serializeValue de frontend/src/lib/domain/backupFormat.ts, com os tipos do Admin SDK. */
export function serializeAdmin(value) {
  if (value === null || value === undefined) return null
  if (value instanceof Timestamp) {
    return { __type: 'timestamp', seconds: value.seconds, nanoseconds: value.nanoseconds, iso: value.toDate().toISOString() }
  }
  if (value instanceof GeoPoint) return { __type: 'geopoint', latitude: value.latitude, longitude: value.longitude }
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return { __type: 'bytes', base64: Buffer.from(value).toString('base64') }
  if (value instanceof DocumentReference) return { __type: 'reference', path: value.path }
  if (typeof value === 'number' && !Number.isFinite(value)) return { __type: 'number', value: String(value) }
  if (Array.isArray(value)) return value.map(serializeAdmin)
  if (typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, serializeAdmin(v)]))
  return value
}

const asObject = snap => Object.fromEntries(snap.docs.map(d => [d.id, serializeAdmin(d.data())]))

/**
 * Quantas leituras o backup vai gastar, sem ler os documentos: cada contagem custa 1 leitura a cada
 * mil documentos. Inclui o próprio custo das contagens.
 */
export async function estimateReads(db) {
  const groups = ['users', 'signupRequests', 'tenants', 'supportLog', ...COLLECTIONS]
  const counts = await Promise.all(groups.map(async name => (await db.collectionGroup(name).count().get()).data().count))
  const docs = counts.reduce((sum, n) => sum + n, 0)
  const countReads = counts.reduce((sum, n) => sum + Math.max(1, Math.ceil(n / 1000)), 0)
  return { docs, reads: docs + countReads }
}

/** Lê um espaço inteiro no formato do app (blush-firestore-backup, versão 1). */
export async function readSpace(db, projectId, tenantId, exportedAt) {
  const tenant = db.doc(`tenants/${tenantId}`)
  const snaps = await Promise.all(COLLECTIONS.map(name => tenant.collection(name).get()))
  return {
    format: 'blush-firestore-backup',
    version: 1,
    projectId,
    tenantId,
    exportedAt: exportedAt.toISOString(),
    counts: Object.fromEntries(COLLECTIONS.map((name, i) => [name, snaps[i].size])),
    collections: Object.fromEntries(COLLECTIONS.map((name, i) => [name, asObject(snaps[i])])),
  }
}

/** Lê o banco inteiro: { accounts, spaces }. spaces é uma lista de arquivos no formato do app. */
export async function readAll(db, projectId, exportedAt = new Date()) {
  const [users, requests, tenants] = await Promise.all(['users', 'signupRequests', 'tenants'].map(name => db.collection(name).get()))
  const spaces = []
  const supportLog = {}
  for (const tenant of tenants.docs) {
    spaces.push(await readSpace(db, projectId, tenant.id, exportedAt))
    const log = await tenant.ref.collection('supportLog').get()
    if (!log.empty) supportLog[tenant.id] = asObject(log)
  }
  return {
    accounts: {
      format: 'blush-contas-backup',
      version: 1,
      projectId,
      exportedAt: exportedAt.toISOString(),
      users: asObject(users),
      signupRequests: asObject(requests),
      tenants: asObject(tenants),
      supportLog,
    },
    spaces,
  }
}
