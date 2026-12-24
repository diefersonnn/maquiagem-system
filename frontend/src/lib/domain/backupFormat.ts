/**
 * Formato do arquivo de backup: os tipos especiais do Firestore viram JSON com a marca "__type".
 * Quem desfaz é o decodeValue de tools/migracao.mjs, e um teste em tools/ confere a ida e a volta.
 */
import { Bytes, DocumentReference, GeoPoint, Timestamp } from 'firebase/firestore'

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
