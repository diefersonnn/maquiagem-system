'use client'

/**
 * Leitura "só o que mudou" de uma coleção do espaço (regras em domain/deltaSync.ts).
 *
 * 1. Com os documentos guardados no aparelho e lidos por inteiro há menos de uma semana: mostra o
 *    guardado na hora e ouve só o que foi gravado depois da gravação mais nova que o aparelho conhece
 *    (updatedAt ou createdAt mais novos; quem cria pode não pôr updatedAt).
 * 2. Senão: ouve as consultas completas, como antes. Quando o servidor responde, anota a leitura
 *    completa e troca para o passo 1, para que uma pausa longa não cobre tudo de novo.
 *
 * Toda gravação nessas coleções precisa pôr updatedAt ou createdAt com a hora do servidor, e toda
 * exclusão precisa anotar o id em settings/apagados: sem isso, os outros aparelhos só ficam sabendo
 * na leitura completa da semana.
 */
import { useEffect, useRef, useState } from 'react'
import {
  getDocsFromCache, onSnapshot, query, Timestamp, where,
  type DocumentData, type FirestoreError, type Query, type QueryDocumentSnapshot, type QuerySnapshot,
} from 'firebase/firestore'
import type { TenantCollection } from './domain/tenant'
import { deviceKey, tenantCol } from './paths'
import { toDate } from './firestore'
import { deltaCutoff, needsFullSync, parseSyncMeta } from './domain/deltaSync'

type Doc = QueryDocumentSnapshot<DocumentData>

export interface SyncedOptions {
  /** Nome no aparelho para anotar a última leitura completa (mude ao mudar as consultas) */
  name: string
  collection: TenantCollection
  /** Consultas que trazem tudo o que interessa (uma leitura por documento) */
  full: () => Query<DocumentData>[]
  /** O documento continua interessando? (ex.: atendimento que saiu da janela da agenda) */
  keep?: (d: Doc) => boolean
  /** Lê tudo de novo se o aparelho guardar bem menos documentos que na última leitura completa */
  checkCount?: boolean
}

/** Hora da gravação no servidor; null para o que ainda está só no aparelho. */
function serverStamps(d: Doc): number[] {
  if (d.metadata.hasPendingWrites) return []
  const data = d.data()
  return [toDate(data.updatedAt), toDate(data.createdAt)].filter((x): x is Date => !!x).map(x => x.getTime())
}

/** Devolve os documentos (sem ordem) ou undefined enquanto carrega. */
export function useSyncedCollection(enabled: boolean, opts: SyncedOptions): { docs: Doc[] | undefined; error: FirestoreError | null } {
  const [state, setState] = useState<{ docs: Doc[] | undefined; error: FirestoreError | null }>({ docs: undefined, error: null })
  const optsRef = useRef(opts)
  optsRef.current = opts
  const { name } = opts

  useEffect(() => {
    if (!enabled) return
    const { collection, full, keep = () => true, checkCount = false } = optsRef.current
    const metaKey = deviceKey(`${name}-sync`)
    let alive = true
    let unsubs: (() => void)[] = []
    const stop = () => { unsubs.forEach(u => u()); unsubs = [] }
    const docs = new Map<string, Doc>()
    const emit = () => { if (alive) setState({ docs: [...docs.values()], error: null }) }
    const fail = (error: FirestoreError) => {
      console.error(`Leitura "${name}" falhou`, error)
      if (alive) setState({ docs: undefined, error })
    }
    const put = (d: Doc) => { if (keep(d)) docs.set(d.id, d); else docs.delete(d.id) }
    const apply = (snap: QuerySnapshot<DocumentData>) => {
      for (const ch of snap.docChanges()) {
        if (ch.type === 'removed') docs.delete(ch.doc.id) // só sai dessas consultas quem foi excluído
        else put(ch.doc)
      }
      emit()
    }

    const listenDelta = (cutoff: number) => {
      stop()
      const since = Timestamp.fromMillis(cutoff)
      for (const field of ['updatedAt', 'createdAt']) {
        unsubs.push(onSnapshot(query(tenantCol(collection), where(field, '>', since)), apply, fail))
      }
    }

    const listenFull = () => {
      const queries = full()
      const results: (QuerySnapshot<DocumentData> | null)[] = queries.map(() => null)
      unsubs = queries.map((q, i) => onSnapshot(q, snap => {
        results[i] = snap
        if (results.some(r => !r)) return
        docs.clear()
        for (const r of results) r!.forEach(put)
        emit()
        if (results.some(r => r!.metadata.fromCache)) return
        // Leitura completa confirmada pelo servidor: daqui em diante, só o que mudar
        try { localStorage.setItem(metaKey, JSON.stringify({ full: Date.now(), count: docs.size })) } catch { /* lê tudo da próxima vez */ }
        const cutoff = deltaCutoff(results.flatMap(r => r!.docs.flatMap(serverStamps)))
        if (cutoff !== null) listenDelta(cutoff)
      }, fail))
    }

    let meta = null
    try { meta = parseSyncMeta(localStorage.getItem(metaKey)) } catch { /* sem acesso: lê tudo */ }
    Promise.all(full().map(q => getDocsFromCache(q))).then(
      cached => {
        if (!alive) return
        const all = new Map<string, Doc>()
        for (const c of cached) c.forEach(d => { all.set(d.id, d) })
        // Sem checkCount (a agenda, cuja quantidade muda sozinha com o passar dos dias), não compara
        const count = checkCount ? all.size : meta?.count ?? 0
        const cutoff = deltaCutoff([...all.values()].flatMap(serverStamps))
        if (all.size === 0 || cutoff === null || needsFullSync(meta, count, Date.now())) return listenFull()
        all.forEach(put)
        emit()
        listenDelta(cutoff)
      },
      () => { if (alive) listenFull() }, // aparelho sem cache (aba anônima, por exemplo)
    )

    return () => { alive = false; stop() }
  }, [enabled, name])

  return state
}
