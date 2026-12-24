'use client'

/** Cadastro de clientes lido "só o que mudou" (ver syncedCollection.ts). */
import { useMemo } from 'react'
import type { Client } from '@/types'
import { tenantCol } from './paths'
import { toClient } from './firestore'
import { useSyncedCollection } from './syncedCollection'
import type { LiveResult } from './live'

const OPTIONS = { name: 'clientes', collection: 'clients' as const, full: () => [tenantCol('clients')], checkCount: true }

export function useSyncedClients(): LiveResult<Client[]> {
  const { docs, error } = useSyncedCollection(true, OPTIONS)
  const data = useMemo(() => docs?.map(toClient).filter((c): c is Client => !!c), [docs])
  return { data, error, loading: data === undefined && !error }
}
