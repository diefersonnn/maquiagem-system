'use client'

/**
 * Leituras "ao vivo" (onSnapshot). Com o cache local, voltar para uma tela em até 30 minutos
 * só cobra os documentos que mudaram, e a tela se atualiza sozinha quando algo é gravado,
 * inclusive em outro aparelho. Substitui a atualização a cada 60 segundos.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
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
import { useAgenda } from './agenda'
import { useRefData } from './refdata'
import { useSyncedCollection } from './syncedCollection'
import { isOpen } from './domain/status'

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

/** Dentro da janela da agenda única (lib/agenda.tsx), filtra dela; fora, pede ao banco. */
export function useAppointmentsBetween(start: Date | null, end: Date | null): LiveResult<Appointment[]> {
  const agenda = useAgenda()
  const from = start?.getTime() ?? null
  const to = end?.getTime() ?? null
  const covered = !!agenda && from !== null && to !== null && from >= agenda.start.getTime() && to <= agenda.end.getTime()
  const key = !covered && from !== null && to !== null ? `apts:${from}:${to}` : null
  const own = useLiveQuery(key, () => queries.appointmentsBetween(start as Date, end as Date), toAppointment)
  const apts = agenda?.apts
  const shared = useMemo(
    () => (covered ? apts?.filter(a => a.date.getTime() >= (from as number) && a.date.getTime() <= (to as number)) : undefined),
    [covered, apts, from, to],
  )
  if (!covered) return own
  return { data: shared, error: agenda.error, loading: shared === undefined && !agenda.error }
}

/** Agendados e confirmados de qualquer data (sempre estão na agenda única). */
export function useOpenAppointments(enabled = true): LiveResult<Appointment[]> {
  const agenda = useAgenda()
  const own = useLiveQuery(enabled && !agenda ? 'apts:open' : null, queries.openAppointments, toAppointment)
  const apts = agenda?.apts
  const shared = useMemo(() => (agenda && enabled ? apts?.filter(a => isOpen(a.status)) : undefined), [agenda, enabled, apts])
  if (!agenda) return own
  if (!enabled) return { data: undefined, error: null, loading: false }
  return { data: shared, error: agenda.error, loading: shared === undefined && !agenda.error }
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

const INVENTORY_SYNC = { name: 'estoque', collection: 'inventory' as const, full: () => [queries.inventory()], checkCount: true }

/** Compras do estoque, da mais nova para a mais antiga, lidas "só o que mudou" (ver syncedCollection.ts). */
export function useInventory(enabled = true): LiveResult<InventoryItem[]> {
  const { deleted } = useRefData()
  const { docs, error } = useSyncedCollection(enabled, INVENTORY_SYNC)
  const data = useMemo(() => docs
    ?.map(toInventoryItem)
    .filter((i): i is InventoryItem => !!i && !deleted.has(i.id))
    .sort((a, b) => b.purchaseDate.getTime() - a.purchaseDate.getTime()), [docs, deleted])
  if (!enabled) return { data: undefined, error: null, loading: false }
  return { data, error, loading: data === undefined && !error }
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
