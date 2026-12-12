/**
 * Backup do Firestore: SOMENTE LEITURA.
 *
 * Este módulo importa apenas funções de leitura do Firestore (collection + getDocsFromServer).
 * Nada aqui grava, altera ou apaga dados no banco. O resultado é um arquivo .json baixado
 * no computador do usuário, com IDs e tipos preservados para permitir uma restauração fiel.
 */
import {
  collection, getDocsFromServer,
  Timestamp, GeoPoint, Bytes, DocumentReference,
} from 'firebase/firestore'
import { db } from './firebase'
import { formatDate } from './utils'

// Todas as coleções usadas pelo sistema (ver src/lib/firestore.ts)
export const BACKUP_COLLECTIONS = [
  'clients', 'appointments', 'financials', 'inventory', 'services', 'paymentMethods', 'settings',
] as const

export type BackupCollection = typeof BACKUP_COLLECTIONS[number]

export const BACKUP_COLLECTION_LABELS: Record<BackupCollection, string> = {
  clients: 'Clientes',
  appointments: 'Atendimentos',
  financials: 'Lançamentos do Caixa',
  inventory: 'Compras',
  services: 'Serviços',
  paymentMethods: 'Formas de pagamento',
  settings: 'Ajustes',
}

export interface BackupFile {
  format: 'blush-firestore-backup'
  version: 1
  projectId: string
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
    BACKUP_COLLECTIONS.map(name => getDocsFromServer(collection(db, name))),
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
    exportedAt: new Date().toISOString(),
    counts,
    collections,
  }
}

/** Baixa o backup como arquivo .json (ex.: blush-backup-2026-12-11_14h30.json). */
export function downloadBackup(backup: BackupFile): string {
  const fileName = `blush-backup-${formatDate(new Date(backup.exportedAt), "yyyy-MM-dd_HH'h'mm")}.json`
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
