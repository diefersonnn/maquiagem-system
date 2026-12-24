'use client'

/**
 * Leituras "ao vivo" (onSnapshot). Com o cache local, voltar para uma tela em até 30 minutos
 * só cobra os documentos que mudaram, e a tela se atualiza sozinha quando algo é gravado,
 * inclusive em outro aparelho. Substitui a atualização a cada 60 segundos.
 */
import { useEffect, useRef, useState } from 'react'
import {
  onSnapshot,
  type DocumentData, type DocumentReference, type DocumentSnapshot, type FirestoreError, type Query, type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { tenantDoc, tenantRoot } from './paths'
import { toTenantInfo, type TenantInfo } from './domain/tenant'
import {
  queries, toAppointment, toBlock, toFinancial, toInventoryItem, toPackage,
} from './firestore'
import type { Appointment, Financial, InventoryItem, Package } from '@/types'
import type { Block } from './domain/workingHours'

export interface LiveResult<T> {
  data: T | undefined
  error: FirestoreError | null
  loading: boolean
}

interface State<T> {
  key: string | null
  data: T | undefined
  error: FirestoreError | null
}

export function useLiveQuery<T>(
  key: string | null,
  build: () => Query<DocumentData>,
  map: (snap: QueryDocumentSnapshot<DocumentData>) => T | null,
): LiveResult<T[]> {
  const [state, setState] = useState<State<T[]>>({ key: null, data: undefined, error: null })
  const buildRef = useRef(build)
  const mapRef = useRef(map)
  buildRef.current = build
  mapRef.current = map

  useEffect(() => {
    if (!key) return
    const unsub = onSnapshot(
      buildRef.current(),
      snap => {
        const rows: T[] = []
        snap.forEach(d => {
          const row = mapRef.current(d)
          if (row) rows.push(row)
        })
        setState({ key, data: rows, error: null })
      },
      error => {
        console.error(`Leitura "${key}" falhou`, error)
        setState({ key, data: undefined, error })
      },
    )
    return unsub
  }, [key])

  const current = state.key === key
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : null,
    loading: !!key && (!current || (state.data === undefined && !state.error)),
  }
}

export function useLiveDoc<T>(
  key: string | null,
  build: () => DocumentReference<DocumentData>,
  map: (snap: DocumentSnapshot<DocumentData>) => T | null,
): LiveResult<T | null> {
  const [state, setState] = useState<State<T | null>>({ key: null, data: undefined, error: null })
  const buildRef = useRef(build)
  const mapRef = useRef(map)
  buildRef.current = build
  mapRef.current = map

  useEffect(() => {
    if (!key) return
    const unsub = onSnapshot(
      buildRef.current(),
      snap => setState({ key, data: mapRef.current(snap), error: null }),
      error => setState({ key, data: undefined, error }),
    )
    return unsub
  }, [key])

  const current = state.key === key
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : null,
    loading: !!key && (!current || (state.data === undefined && !state.error)),
  }
}

// ─── Leituras usadas pelas telas ─────────────────────────────────────────────

export function useAppointmentsBetween(start: Date | null, end: Date | null): LiveResult<Appointment[]> {
  const key = start && end ? `apts:${start.getTime()}:${end.getTime()}` : null
  return useLiveQuery(key, () => queries.appointmentsBetween(start as Date, end as Date), toAppointment)
}

export function useOpenAppointments(enabled = true): LiveResult<Appointment[]> {
  return useLiveQuery(enabled ? 'apts:open' : null, queries.openAppointments, toAppointment)
}

export function useCompletedAppointments(enabled = true): LiveResult<Appointment[]> {
  return useLiveQuery(enabled ? 'apts:completed' : null, queries.completedAppointments, toAppointment)
}

export function useClientAppointments(clientId: string | null): LiveResult<Appointment[]> {
  return useLiveQuery(clientId ? `apts:client:${clientId}` : null, () => queries.clientAppointments(clientId as string), toAppointment)
}

export function useClientPackages(clientId: string | null): LiveResult<Package[]> {
  return useLiveQuery(clientId ? `packages:client:${clientId}` : null, () => queries.clientPackages(clientId as string), toPackage)
}

export function useFinancialsBetween(start: Date | null, end: Date | null): LiveResult<Financial[]> {
  const key = start && end ? `fins:${start.getTime()}:${end.getTime()}` : null
  return useLiveQuery(key, () => queries.financialsBetween(start as Date, end as Date), toFinancial)
}

export function useInventory(enabled = true): LiveResult<InventoryItem[]> {
  return useLiveQuery(enabled ? 'inventory' : null, queries.inventory, toInventoryItem)
}

export function useAppointment(id: string | null): LiveResult<Appointment | null> {
  return useLiveDoc(id ? `appointments/${id}` : null, () => tenantDoc('appointments', id as string), toAppointment)
}

export function useInventoryItem(id: string | null): LiveResult<InventoryItem | null> {
  return useLiveDoc(id ? `inventory/${id}` : null, () => tenantDoc('inventory', id as string), toInventoryItem)
}

/** Bloqueios da agenda que ainda não acabaram em `from` (o dia mostrado, por exemplo). */
export function useBlocksFrom(from: Date | null): LiveResult<Block[]> {
  return useLiveQuery(from ? `blocks:${from.getTime()}` : null, () => queries.blocksFrom(from as Date), toBlock)
}

/** Nome e tipo do espaço aberto. */
export function useTenantInfo(): LiveResult<TenantInfo | null> {
  return useLiveDoc('tenant', tenantRoot, snap => toTenantInfo(snap.data() ?? null))
}
