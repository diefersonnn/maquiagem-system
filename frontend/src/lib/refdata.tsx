'use client'

/**
 * Dados de apoio usados em todas as telas: nome e tipo do espaço, clientes, serviços, formas de
 * pagamento e configurações.
 * Lidos uma vez por sessão (ao vivo), em vez de uma leitura extra por atendimento exibido.
 */
import { createContext, useContext, useMemo } from 'react'
import type { FirestoreError } from 'firebase/firestore'
import type { Appointment, AppointmentView, AppSettings, Client, PaymentMethod, Service } from '@/types'
import {
  queries, settingsFrom, toDate, toPaymentMethod, toService, toSettingEntry,
} from './firestore'
import { useLiveQuery, useTenantInfo } from './live'
import { useSyncedClients } from './syncedClients'
import { decodeDeleted, DELETED_DOC } from './domain/deltaSync'
import { toTenantInfo, type TenantInfo } from './domain/tenant'
import { TENANT_TEXTS, type TenantTexts } from './domain/tenantType'
import { compareClients, fullName } from './domain/clients'
import type { SyncAppointment } from './domain/finance'
import type { Subscription } from './domain/subscription'
import { decodeVisits, VISITS_DOC, type VisitCount } from './domain/visits'

export interface RefData {
  /** Quem está usando é o suporte, e não a profissional */
  support: boolean
  subscription: Subscription
  /** Nome vazio enquanto carrega */
  tenant: TenantInfo
  /** Textos e sugestões do tipo do espaço */
  texts: TenantTexts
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
  /** Contagem de visitas de cada cliente (settings/visitas); null enquanto nunca foi feita */
  visits: VisitCount | null
  /** Ids de clientes e atendimentos excluídos (settings/apagados) */
  deleted: Set<string>
  ready: boolean
  error: FirestoreError | null
  methodName: (id: string | null) => string
}

const RefDataContext = createContext<RefData | null>(null)

type SettingRow = { id: string; value: string; visits?: VisitCount | null; deleted?: Set<string> }

const NONE = new Set<string>()

/** Documentos de settings que não são configurações */
const NOT_SETTINGS = new Set([VISITS_DOC, DELETED_DOC])

/** A contagem de visitas e os excluídos vêm no mesmo pacote das configurações, sem leitura a mais. */
function toSettingRow(snap: Parameters<typeof toSettingEntry>[0]): SettingRow | null {
  if (snap.id === VISITS_DOC) return { id: snap.id, value: '', visits: decodeVisits(snap.data(), toDate) }
  if (snap.id === DELETED_DOC) return { id: snap.id, value: '', deleted: decodeDeleted(snap.data()) }
  return toSettingEntry(snap)
}

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })

export function RefDataProvider({ support, subscription, children }: { support: boolean; subscription: Subscription; children: React.ReactNode }) {
  const tenantInfo = useTenantInfo()
  const clients = useSyncedClients()
  const services = useLiveQuery('ref:services', queries.services, toService)
  const pms = useLiveQuery('ref:paymentMethods', queries.paymentMethods, toPaymentMethod)
  const settings = useLiveQuery('ref:settings', queries.settings, toSettingRow)

  const value = useMemo<RefData>(() => {
    const deleted = settings.data?.find(e => e.id === DELETED_DOC)?.deleted
    const clientList = (clients.data ?? []).filter(c => !deleted?.has(c.id)).sort(compareClients)
    const serviceList = [...(services.data ?? [])].sort(byName)
    const pmList = [...(pms.data ?? [])].sort(byName)
    const pmById = new Map(pmList.map(p => [p.id, p]))
    const tenant = tenantInfo.data ?? toTenantInfo(null)
    const texts = TENANT_TEXTS[tenant.type]
    return {
      support,
      subscription,
      tenant,
      texts,
      clients: clientList,
      clientsById: new Map(clientList.map(c => [c.id, c])),
      clientsReady: clients.data !== undefined,
      services: serviceList,
      activeServices: serviceList.filter(s => s.active),
      servicesById: new Map(serviceList.map(s => [s.id, s])),
      paymentMethods: pmList,
      activePaymentMethods: pmList.filter(p => p.active),
      pmById,
      settings: settingsFrom((settings.data ?? []).filter(e => !NOT_SETTINGS.has(e.id)), texts.templates),
      visits: settings.data?.find(e => e.id === VISITS_DOC)?.visits ?? null,
      deleted: deleted ?? NONE,
      ready: clients.data !== undefined && services.data !== undefined && pms.data !== undefined && settings.data !== undefined,
      error: tenantInfo.error ?? clients.error ?? services.error ?? pms.error ?? settings.error,
      methodName: (id: string | null) => (id ? pmById.get(id)?.name ?? 'Forma removida' : 'Sem forma definida'),
    }
  }, [support, subscription, tenantInfo.data, tenantInfo.error, clients.data, clients.error, services.data, services.error, pms.data, pms.error, settings.data, settings.error])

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
    clientLabel: client ? fullName(client) : apt.clientName || (ref.clientsReady ? 'Cliente fora do cadastro' : '…'),
    serviceLabel: apt.services && apt.services.length > 1
      ? apt.services.map(s => ref.servicesById.get(s.id)?.name ?? s.name).join(' + ')
      : service?.name ?? apt.serviceName ?? (apt.serviceId ? 'Serviço removido' : 'Avulso'),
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
