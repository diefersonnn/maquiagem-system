'use client'

/**
 * Dados de apoio usados em todas as telas: clientes, serviços, formas de pagamento e configurações.
 * Lidos uma vez por sessão (ao vivo), em vez de uma leitura extra por atendimento exibido.
 */
import { createContext, useContext, useMemo } from 'react'
import type { FirestoreError } from 'firebase/firestore'
import type { Appointment, AppointmentView, AppSettings, Client, PaymentMethod, Service } from '@/types'
import {
  queries, settingsFrom, toClient, toPaymentMethod, toService, toSettingEntry,
} from './firestore'
import { useLiveQuery } from './live'
import { compareClients, fullName } from './domain/clients'
import type { SyncAppointment } from './domain/finance'

export interface RefData {
  clients: Client[]
  clientsById: Map<string, Client>
  clientsReady: boolean
  services: Service[]
  activeServices: Service[]
  servicesById: Map<string, Service>
  paymentMethods: PaymentMethod[]
  activePaymentMethods: PaymentMethod[]
  pmById: Map<string, PaymentMethod>
  settings: AppSettings
  ready: boolean
  error: FirestoreError | null
  methodName: (id: string | null) => string
}

const RefDataContext = createContext<RefData | null>(null)

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })

export function RefDataProvider({ children }: { children: React.ReactNode }) {
  const clients = useLiveQuery('ref:clients', queries.clients, toClient)
  const services = useLiveQuery('ref:services', queries.services, toService)
  const pms = useLiveQuery('ref:paymentMethods', queries.paymentMethods, toPaymentMethod)
  const settings = useLiveQuery('ref:settings', queries.settings, toSettingEntry)

  const value = useMemo<RefData>(() => {
    const clientList = [...(clients.data ?? [])].sort(compareClients)
    const serviceList = [...(services.data ?? [])].sort(byName)
    const pmList = [...(pms.data ?? [])].sort(byName)
    const pmById = new Map(pmList.map(p => [p.id, p]))
    return {
      clients: clientList,
      clientsById: new Map(clientList.map(c => [c.id, c])),
      clientsReady: clients.data !== undefined,
      services: serviceList,
      activeServices: serviceList.filter(s => s.active),
      servicesById: new Map(serviceList.map(s => [s.id, s])),
      paymentMethods: pmList,
      activePaymentMethods: pmList.filter(p => p.active),
      pmById,
      settings: settingsFrom(settings.data ?? []),
      ready: clients.data !== undefined && services.data !== undefined && pms.data !== undefined && settings.data !== undefined,
      error: clients.error ?? services.error ?? pms.error ?? settings.error,
      methodName: (id: string | null) => (id ? pmById.get(id)?.name ?? 'Forma removida' : 'Sem forma definida'),
    }
  }, [clients.data, clients.error, services.data, services.error, pms.data, pms.error, settings.data, settings.error])

  return <RefDataContext.Provider value={value}>{children}</RefDataContext.Provider>
}

export function useRefData(): RefData {
  const ctx = useContext(RefDataContext)
  if (!ctx) throw new Error('useRefData fora do RefDataProvider')
  return ctx
}

export function toView(apt: Appointment, ref: RefData): AppointmentView {
  const client = ref.clientsById.get(apt.clientId) ?? null
  const service = ref.servicesById.get(apt.serviceId) ?? null
  const paymentMethod = apt.paymentMethodId ? ref.pmById.get(apt.paymentMethodId) ?? null : null
  return {
    ...apt,
    client,
    service,
    paymentMethod,
    clientLabel: client ? fullName(client) : apt.clientName || (ref.clientsReady ? 'Cliente removida' : '…'),
    serviceLabel: service?.name ?? apt.serviceName ?? (apt.serviceId ? 'Serviço removido' : 'Avulso'),
  }
}

/** Atendimentos com nome da cliente, serviço e forma de pagamento resolvidos. */
export function useAppointmentViews(apts: Appointment[] | undefined): AppointmentView[] | undefined {
  const ref = useRefData()
  return useMemo(() => apts?.map(a => toView(a, ref)), [apts, ref])
}

export function syncFromView(v: AppointmentView): SyncAppointment {
  return {
    id: v.id,
    status: v.status,
    value: v.value,
    deposit: v.deposit,
    date: v.date,
    clientId: v.clientId || null,
    paymentMethodId: v.paymentMethodId,
    clientName: v.clientLabel,
    serviceName: v.serviceLabel,
  }
}
