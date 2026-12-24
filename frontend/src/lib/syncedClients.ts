'use client'

/**
 * Cadastro de clientes lido "só o que mudou" (regras em domain/deltaSync.ts).
 *
 * 1. Com o cadastro guardado no aparelho e lido por inteiro há menos de uma semana: mostra o guardado
 *    na hora e ouve só os cadastros com updatedAt depois da gravação mais nova que o aparelho conhece.
 * 2. Senão: ouve a coleção inteira, como antes. Quando o servidor responde, anota a leitura completa
 *    e troca para o passo 1, para que uma pausa longa não cobre tudo de novo.
 *
 * Toda gravação em clients precisa pôr updatedAt (serverTimestamp), e toda exclusão precisa anotar o
 * id em settings/apagados: sem isso, os outros aparelhos só ficam sabendo na leitura completa da semana.
 */
import { useEffect, useState } from 'react'
import {
  getDocsFromCache, onSnapshot, query, Timestamp, where,
  type DocumentData, type FirestoreError, type QueryDocumentSnapshot, type QuerySnapshot,
} from 'firebase/firestore'
import type { Client } from '@/types'
import { deviceKey, tenantCol } from './paths'
import { toClient, toDate } from './firestore'
import { deltaCutoff, needsFullSync, parseSyncMeta } from './domain/deltaSync'
import type { LiveResult } from './live'

const META = 'clientes-sync'

/** Hora da gravação no servidor; null para o que ainda está só no aparelho. */
function serverStamp(d: QueryDocumentSnapshot<DocumentData>): number | null {
  if (d.metadata.hasPendingWrites) return null
  const data = d.data()
  return (toDate(data.updatedAt) ?? toDate(data.createdAt))?.getTime() ?? null
}

function readMeta() {
  try { return parseSyncMeta(localStorage.getItem(deviceKey(META))) } catch { return null }
}

function writeMeta(count: number) {
  try { localStorage.setItem(deviceKey(META), JSON.stringify({ full: Date.now(), count })) } catch { /* sem espaço: lê tudo da próxima vez */ }
}

export function useSyncedClients(): LiveResult<Client[]> {
  const [state, setState] = useState<{ data: Client[] | undefined; error: FirestoreError | null }>({ data: undefined, error: null })

  useEffect(() => {
    let alive = true
    let unsub: (() => void) | null = null
    const docs = new Map<string, QueryDocumentSnapshot<DocumentData>>()
    const emit = () => {
      if (!alive) return
      const rows: Client[] = []
      for (const d of docs.values()) {
        const c = toClient(d)
        if (c) rows.push(c)
      }
      setState({ data: rows, error: null })
    }
    const fail = (error: FirestoreError) => {
      console.error('Leitura "clientes" falhou', error)
      if (alive) setState({ data: undefined, error })
    }
    const apply = (snap: QuerySnapshot<DocumentData>) => {
      for (const ch of snap.docChanges()) {
        if (ch.type === 'removed') docs.delete(ch.doc.id)
        else docs.set(ch.doc.id, ch.doc)
      }
      emit()
    }

    const listenDelta = (cutoff: number) => {
      unsub?.()
      unsub = onSnapshot(query(tenantCol('clients'), where('updatedAt', '>', Timestamp.fromMillis(cutoff))), apply, fail)
    }

    const listenFull = () => {
      unsub = onSnapshot(tenantCol('clients'), snap => {
        docs.clear()
        snap.forEach(d => { docs.set(d.id, d) })
        emit()
        if (snap.metadata.fromCache) return
        // Leitura completa confirmada pelo servidor: daqui em diante, só o que mudar
        writeMeta(snap.size)
        const cutoff = deltaCutoff(snap.docs.map(serverStamp))
        if (cutoff !== null) listenDelta(cutoff)
      }, fail)
    }

    getDocsFromCache(tenantCol('clients')).then(
      cached => {
        if (!alive) return
        if (needsFullSync(readMeta(), cached.size, Date.now())) return listenFull()
        const cutoff = deltaCutoff(cached.docs.map(serverStamp))
        if (cutoff === null) return listenFull()
        cached.forEach(d => { docs.set(d.id, d) })
        emit()
        listenDelta(cutoff)
      },
      () => { if (alive) listenFull() }, // aparelho sem cache (aba anônima, por exemplo)
    )

    return () => { alive = false; unsub?.() }
  }, [])

  return { data: state.data, error: state.error, loading: state.data === undefined && !state.error }
}
