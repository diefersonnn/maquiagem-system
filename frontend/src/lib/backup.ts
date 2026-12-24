/**
 * Backup do Firestore: SOMENTE LEITURA.
 *
 * Lê só o espaço da conta, com uma única função do Firestore (getDocsFromServer).
 * Nada aqui grava, altera ou apaga dados no banco. O resultado é um arquivo .json baixado
 * no computador do usuário, com IDs e tipos preservados para permitir uma restauração fiel.
 */
import {
  getDocsFromServer,
  Timestamp, GeoPoint, Bytes, DocumentReference,
} from 'firebase/firestore'
import { db } from './firebase'
import { currentTenant, tenantCol } from './paths'
import { TENANT_COLLECTIONS, type TenantCollection } from './domain/tenant'
import { formatDate } from './utils'

export const BACKUP_COLLECTIONS = TENANT_COLLECTIONS
export type BackupCollection = TenantCollection

export const BACKUP_COLLECTION_LABELS: Record<BackupCollection, string> = {
  clients: 'Clientes',
  appointments: 'Atendimentos',
  financials: 'Lançamentos do Caixa',
  inventory: 'Compras',
  services: 'Serviços',
  paymentMethods: 'Formas de pagamento',
  settings: 'Ajustes',
  blocks: 'Horários bloqueados',
  packages: 'Pacotes de sessões',
}

export interface BackupFile {
  format: 'blush-firestore-backup'
  version: 1
  projectId: string
  tenantId?: string   // ausente nos backups de antes dos espaços
  exportedAt: string
  counts: Record<BackupCollection, number>
  collections: Record<BackupCollection, Record<string, Record<string, unknown>>>
}

/** Converte um valor do Firestore para JSON, marcando os tipos especiais com "__type". */
export function serializeValue(value: unknown): unknown {
  if (value === null || value === undefined) return null
  if (value instanceof Timestamp) {
    return { __type: 'timestamp', seconds: value.seconds, nanoseconds: value.nanoseconds, iso: value.toDate().toISOString() }
  }
  if (value instanceof GeoPoint) return { __type: 'geopoint', latitude: value.latitude, longitude: value.longitude }
  if (value instanceof Bytes) return { __type: 'bytes', base64: value.toBase64() }
  if (value instanceof DocumentReference) return { __type: 'reference', path: value.path }
  if (typeof value === 'number' && !Number.isFinite(value)) return { __type: 'number', value: String(value) }
  if (Array.isArray(value)) return value.map(serializeValue)
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) out[key] = serializeValue(v)
    return out
  }
  return value
}

/**
 * Lê todas as coleções direto do servidor (nunca do cache local, para não salvar dados
 * desatualizados). Se estiver sem internet, falha em vez de gerar um backup incompleto.
 */
export async function exportFirestoreBackup(): Promise<BackupFile> {
  const snapshots = await Promise.all(
    BACKUP_COLLECTIONS.map(name => getDocsFromServer(tenantCol(name))),
  )

  const collections = {} as BackupFile['collections']
  const counts = {} as BackupFile['counts']
  BACKUP_COLLECTIONS.forEach((name, i) => {
    const docs: Record<string, Record<string, unknown>> = {}
    snapshots[i].docs.forEach(d => { docs[d.id] = serializeValue(d.data()) as Record<string, unknown> })
    collections[name] = docs
    counts[name] = snapshots[i].size
  })

  return {
    format: 'blush-firestore-backup',
    version: 1,
    projectId: db.app.options.projectId ?? 'desconhecido',
    tenantId: currentTenant(),
    exportedAt: new Date().toISOString(),
    counts,
    collections,
  }
}

/** Baixa um texto como arquivo (ex.: os dados de uma cliente). */
export function downloadText(fileName: string, text: string, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** Baixa o backup como arquivo .json (ex.: backup-2026-12-11_14h30.json). */
export function downloadBackup(backup: BackupFile): string {
  const fileName = `backup-${formatDate(new Date(backup.exportedAt), "yyyy-MM-dd_HH'h'mm")}.json`
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Revogar só depois que o navegador iniciar o download
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return fileName
}
