/**
 * Acesso ao Firestore.
 *
 * Todo caminho fica dentro do espaço da conta (tenants/{tenantId}/..., ver paths.ts).
 * Feito para o plano Spark (gratuito): nenhuma consulta aqui precisa de índice composto.
 * Só usamos faixa de data com orderBy no mesmo campo, ou igualdade em um único campo
 * (clientId, status, appointmentId), ordenando no aparelho.
 *
 * Nada aqui grava sozinho: toda gravação parte de um toque da usuária. A única exceção é a contagem
 * de visitas (settings/visitas, ver domain/visits.ts), que é refeita ao abrir "Chamar de volta" uma vez por mês.
 */
import {
  arrayRemove, arrayUnion, deleteDoc, deleteField, doc, getDoc, getDocFromCache, getDocs, getDocsFromCache, increment, limit, orderBy, query,
  serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
  type DocumentData, type DocumentSnapshot, type Query, type QueryDocumentSnapshot, type WriteBatch,
} from 'firebase/firestore'
import { db } from './firebase'
import { tenantCol as col, tenantDoc, tenantRoot } from './paths'
import { cleanTenantName, type TenantType } from './domain/tenant'
import type { TenantTexts } from './domain/tenantType'
import type {
  Appointment, AppointmentStatus, AppSettings, Client, ContactType, Financial, FinancialType,
  InventoryItem, PaymentMethod, Service,
  Package,
} from '@/types'
import { atNoon, effectiveDay } from './domain/dates'
import { isValidMoney, round2 } from './domain/money'
import { isAppointmentStatus, isOpen } from './domain/status'
import { planAppointmentFinancials, type FinancialOp, type LinkedFinancial, type SyncAppointment } from './domain/finance'
import { DEFAULT_INTERVAL_MINUTES, SETTING_KEYS } from './domain/messages'
import { cleanDuration, findConflict } from './domain/slots'
import { BLOCK_REASON_MAX, parseWorkingHours, type Block } from './domain/workingHours'
import { fullName, healthConsent } from './domain/clients'
import { cleanTags } from './domain/tags'
import { cleanQuantity, storedQuantity } from './domain/stock'
import type { ImportRow } from './domain/importContacts'
import { cleanNotes, planAddNote, type ClientNote } from './domain/notes'
import { anonymizedClientFields, planAnonymize } from './domain/anonymize'
import { STARTER_PAYMENT_METHODS } from './domain/starter'
import { PACKAGE_MAX_SESSIONS, validSessions } from './domain/packages'
import { accessState, READ_ONLY_MESSAGE, type Subscription } from './domain/subscription'
import { parsePixSettings } from './domain/pix'
import { visitStats, type VisitStats } from './domain/clients'
import { encodeVisit, encodeVisits, touchesVisits, VISITS_DOC } from './domain/visits'
import { DELETED_DOC } from './domain/deltaSync'

// ─── Conversão dos documentos ────────────────────────────────────────────────

type Snap = QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>

function dataOf(snap: Snap): DocumentData | null {
  if (!snap.exists()) return null
  return snap.data({ serverTimestamps: 'estimate' }) ?? null
}

export function toDate(v: unknown): Date | null {
  if (v instanceof Timestamp) return v.toDate()
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v
  if (typeof v === 'string' || typeof v === 'number') {
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const textOrNull = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)
const optional = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined)
const idOrNull = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
/** NaN (gravado por versões antigas com o valor vazio) vira 0. */
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** Parte de users/{uid} que fala da assinatura. */
export function toSubscription(d: DocumentData): Subscription {
  return { paidUntil: toDate(d.pagoAte), monthlyPrice: num(d.precoMensal) || null, autoRenew: d.renovaSozinha === true }
}

export function toClient(snap: Snap): Client | null {
  const d = dataOf(snap)
  if (!d) return null
  const contactType: ContactType | undefined =
    d.contactType === 'whatsapp' || d.contactType === 'instagram' || d.contactType === 'facebook' ? d.contactType : undefined
  return {
    id: snap.id,
    firstName: text(d.firstName),
    lastName: text(d.lastName),
    phone: text(d.phone),
    contactType,
    instagram: optional(d.instagram),
    facebook: optional(d.facebook),
    birthday: optional(d.birthday),
    skinType: optional(d.skinType),
    allergies: optional(d.allergies),
    healthConsentAt: toDate(d.healthConsentAt),
    anonymizedAt: toDate(d.anonymizedAt),
    preferences: optional(d.preferences),
    notes: optional(d.notes),
    tags: cleanTags(d.tags),
    log: cleanNotes(d.log, toDate),
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
  }
}

export function toService(snap: Snap): Service | null {
  const d = dataOf(snap)
  if (!d) return null
  return { id: snap.id, name: text(d.name) || 'Serviço', price: num(d.price), duration: cleanDuration(d.duration), active: d.active !== false, createdAt: toDate(d.createdAt) }
}

export function toPaymentMethod(snap: Snap): PaymentMethod | null {
  const d = dataOf(snap)
  if (!d) return null
  return { id: snap.id, name: text(d.name) || 'Forma de pagamento', active: d.active !== false, createdAt: toDate(d.createdAt) }
}

export function toAppointment(snap: Snap): Appointment | null {
  const d = dataOf(snap)
  if (!d) return null
  const date = toDate(d.date)
  if (!date) return null
  return {
    id: snap.id,
    clientId: text(d.clientId),
    serviceId: text(d.serviceId),
    paymentMethodId: idOrNull(d.paymentMethodId),
    date,
    status: isAppointmentStatus(d.status) ? d.status : 'SCHEDULED',
    notes: textOrNull(d.notes),
    value: num(d.value),
    deposit: num(d.deposit),
    duration: cleanDuration(d.duration),
    services: Array.isArray(d.services) && d.services.length > 1
      ? d.services.map((s: Record<string, unknown>) => ({ id: text(s?.id), name: text(s?.name), price: num(s?.price), duration: cleanDuration(s?.duration) }))
      : null,
    clientName: textOrNull(d.clientName),
    serviceName: textOrNull(d.serviceName),
    packageId: idOrNull(d.packageId),
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
  }
}

export function toPackage(snap: Snap): Package | null {
  const d = dataOf(snap)
  if (!d) return null
  const total = num(d.total)
  if (!validSessions(total)) return null
  return {
    id: snap.id,
    clientId: text(d.clientId),
    clientName: text(d.clientName),
    serviceId: text(d.serviceId),
    serviceName: text(d.serviceName) || 'Serviço',
    total,
    price: num(d.price),
    paymentMethodId: idOrNull(d.paymentMethodId),
    soldAt: toDate(d.soldAt) ?? toDate(d.createdAt) ?? new Date(0),
    expiresAt: toDate(d.expiresAt),
    notes: textOrNull(d.notes),
    financialId: idOrNull(d.financialId),
    createdAt: toDate(d.createdAt),
  }
}

export function toFinancial(snap: Snap): Financial | null {
  const d = dataOf(snap)
  if (!d) return null
  const date = toDate(d.date)
  if (!date) return null
  const appointmentId = idOrNull(d.appointmentId)
  return {
    id: snap.id,
    type: d.type === 'EXPENSE' ? 'EXPENSE' : 'INCOME',
    kind: d.kind === 'deposit' || d.kind === 'balance' ? d.kind : null,
    clientId: idOrNull(d.clientId),
    appointmentId,
    inventoryId: idOrNull(d.inventoryId),
    paymentMethodId: idOrNull(d.paymentMethodId),
    description: text(d.description),
    value: num(d.value),
    date,
    day: effectiveDay(date, !!appointmentId),
    category: textOrNull(d.category),
    createdAt: toDate(d.createdAt),
  }
}

export function toInventoryItem(snap: Snap): InventoryItem | null {
  const d = dataOf(snap)
  if (!d) return null
  const purchaseDate = toDate(d.purchaseDate) ?? toDate(d.createdAt) ?? new Date(0)
  return {
    id: snap.id,
    name: text(d.name) || 'Produto',
    value: num(d.value),
    purchaseDate,
    day: effectiveDay(purchaseDate, false),
    notes: textOrNull(d.notes),
    category: textOrNull(d.category),
    financialId: idOrNull(d.financialId),
    createdAt: toDate(d.createdAt),
    quantity: storedQuantity(d.quantity),
    minQuantity: cleanQuantity(d.minQuantity),
  }
}

export function toBlock(snap: Snap): Block | null {
  const d = dataOf(snap)
  if (!d) return null
  const start = toDate(d.start), end = toDate(d.end)
  if (!start || !end || end <= start) return null
  return { id: snap.id, start, end, reason: textOrNull(d.reason) }
}

export function toSettingEntry(snap: Snap): { id: string; value: string } | null {
  const d = dataOf(snap)
  if (!d) return null
  return { id: snap.id, value: d.value == null ? '' : String(d.value) }
}

/** Configurações com os valores padrão em memória (nada é gravado ao ler). */
export function settingsFrom(entries: { id: string; value: string }[], defaults: TenantTexts['templates']): AppSettings {
  const map = new Map(entries.map(e => [e.id, e.value]))
  const interval = Number.parseInt(map.get(SETTING_KEYS.interval) ?? '', 10)
  return {
    intervalMinutes: Number.isFinite(interval) && interval >= 0 ? interval : DEFAULT_INTERVAL_MINUTES,
    reminderTemplate: map.get(SETTING_KEYS.reminder)?.trim() || defaults.reminder,
    winBackTemplate: map.get(SETTING_KEYS.winBack)?.trim() || defaults.winBack,
    birthdayTemplate: map.get(SETTING_KEYS.birthday)?.trim() || defaults.birthday,
    workingHours: parseWorkingHours(map.get(SETTING_KEYS.workingHours)),
    publicTimes: map.get(SETTING_KEYS.publicTimes) === '1',
    pageBooking: map.get(SETTING_KEYS.pageBooking) === '1',
    hasWorkingHours: !!map.get(SETTING_KEYS.workingHours)?.trim(),
    pix: parsePixSettings(map.get(SETTING_KEYS.pix)),
  }
}

// ─── Consultas (todas atendidas pelos índices automáticos) ───────────────────

const ts = (d: Date) => Timestamp.fromDate(d)

export const queries = {
  clients: (): Query<DocumentData> => col('clients'),
  services: (): Query<DocumentData> => col('services'),
  paymentMethods: (): Query<DocumentData> => col('paymentMethods'),
  settings: (): Query<DocumentData> => col('settings'),
  /** Bloqueios que terminam depois de `from` (os passados não interessam à agenda). */
  blocksFrom: (from: Date) => query(col('blocks'), where('end', '>', ts(from))),
  appointmentsBetween: (start: Date, end: Date) =>
    query(col('appointments'), where('date', '>=', ts(start)), where('date', '<=', ts(end)), orderBy('date', 'asc')),
  /** Agendados e confirmados de qualquer data: pendentes, de hoje e próximos. */
  openAppointments: () => query(col('appointments'), where('status', 'in', ['SCHEDULED', 'CONFIRMED'])),
  completedAppointments: () => query(col('appointments'), where('status', '==', 'COMPLETED')),
  clientAppointments: (clientId: string) => query(col('appointments'), where('clientId', '==', clientId)),
  clientPackages: (clientId: string) => query(col('packages'), where('clientId', '==', clientId)),
  financialsBetween: (start: Date, end: Date) =>
    query(col('financials'), where('date', '>=', ts(start)), where('date', '<=', ts(end)), orderBy('date', 'desc')),
  inventory: () => query(col('inventory'), orderBy('purchaseDate', 'desc')),
}

/** Lê do servidor com internet; sem internet, do cache do aparelho (para não travar a tela). */
async function readQuery(q: Query<DocumentData>) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return getDocsFromCache(q)
  return getDocs(q)
}

// ─── Gravação com internet fraca ─────────────────────────────────────────────

type LateErrorListener = (err: unknown) => void
const lateErrorListeners = new Set<LateErrorListener>()

/** Erros de gravações que terminaram depois de a tela já ter seguido em frente. */
export function onLateWriteError(fn: LateErrorListener): () => void {
  lateErrorListeners.add(fn)
  return () => { lateErrorListeners.delete(fn) }
}

/** Vencimento da assinatura da conta aberta. Para o suporte, é sempre null. */
let paidUntil: Date | null = null

export function setPaidUntil(date: Date | null) {
  paidUntil = date
}

/** A assinatura venceu há mais de alguns dias: dá para ver tudo, e nada é gravado. */
export function isReadOnly(): boolean {
  return accessState(paidUntil, new Date()) === 'readOnly'
}

/**
 * Grava e espera a confirmação do servidor por alguns segundos. Sem resposta (sem internet), a
 * gravação continua na fila do aparelho e vai para a nuvem quando a conexão voltar: devolve 'queued'.
 *
 * Com o acesso só para consulta, nem começa: sem internet, a gravação ficaria na fila e seria
 * recusada pelo servidor depois.
 */
export function commit(write: () => Promise<unknown>, ms = 6000): Promise<'saved' | 'queued'> {
  if (isReadOnly()) return Promise.reject(new Error(READ_ONLY_MESSAGE))
  // Sem rede, não adianta esperar o servidor: responde já (depois dos erros de validação, que vêm antes)
  const wait = typeof navigator !== 'undefined' && navigator.onLine === false ? 0 : ms
  return new Promise((resolve, reject) => {
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; resolve('queued') }, wait)
    changePending(1)
    write().then(
      () => { clearTimeout(timer); changePending(-1); if (!timedOut) resolve('saved') },
      err => {
        clearTimeout(timer)
        changePending(-1)
        if (timedOut) lateErrorListeners.forEach(fn => fn(err))
        else reject(err)
      },
    )
  })
}

/** Gravações começadas nesta abertura do app e ainda sem confirmação do servidor. */
let pendingWrites = 0
const pendingListeners = new Set<(count: number) => void>()

function changePending(delta: number) {
  pendingWrites = Math.max(0, pendingWrites + delta)
  pendingListeners.forEach(fn => fn(pendingWrites))
}

/** Avisa quantas alterações esperam a internet (chama já com o número atual). */
export function onPendingWrites(fn: (count: number) => void): () => void {
  pendingListeners.add(fn)
  fn(pendingWrites)
  return () => { pendingListeners.delete(fn) }
}

export function errorMessage(err: unknown, fallback = 'Não foi possível salvar. Tente de novo.'): string {
  const code = (err as { code?: unknown } | null)?.code
  if (code === 'permission-denied') return 'O banco recusou o pedido (permissão). Confira as regras do Firestore.'
  if (code === 'unavailable') return 'Sem conexão com o Firebase. Verifique a internet.'
  // Cota diária do plano grátis (50 mil leituras, 20 mil gravações). Volta à meia-noite do Pacífico
  if (code === 'resource-exhausted') return 'O limite diário do banco acabou. Volta sozinho de madrugada, entre 4h e 5h. O que você já salvou está guardado.'
  if (err instanceof Error && err.message && typeof code !== 'string') return err.message
  return fallback
}

// ─── Clientes ────────────────────────────────────────────────────────────────
// Toda gravação aqui põe updatedAt: os aparelhos pedem ao banco só os cadastros mais novos (syncedClients.ts).

export interface ClientInput {
  firstName: string
  lastName: string
  contactType: ContactType
  phone: string
  instagram: string
  facebook: string
  birthday: string
  skinType: string
  allergies: string
  preferences: string
  notes: string
  /** A pessoa autorizou anotar as alergias (obrigatório quando há alergia) */
  healthConsent: boolean
  /** Ausente: não mexe nas etiquetas (cadastro rápido) */
  tags?: string[]
}

function clientFields(input: ClientInput, previousConsent: Date | null = null) {
  const consent = healthConsent(input.allergies, input.healthConsent, previousConsent)
  if (consent === 'missing') throw new Error('Marque que a pessoa autorizou anotar as alergias, ou deixe o campo vazio')
  const firstName = input.firstName.trim().replace(/\s+/g, ' ')
  const lastName = input.lastName.trim().replace(/\s+/g, ' ')
  if (!firstName) throw new Error('Informe o nome')
  return {
    firstName,
    lastName,
    contactType: input.contactType,
    phone: input.phone.trim(),
    instagram: input.instagram.trim(),
    facebook: input.facebook.trim(),
    birthday: input.birthday,
    skinType: input.skinType,
    allergies: input.allergies.trim(),
    preferences: input.preferences.trim(),
    notes: input.notes.trim(),
    ...(input.tags && { tags: cleanTags(input.tags) }),
    ...(consent === 'clear' && { healthConsentAt: null }),
    ...(consent === 'now' && { healthConsentAt: serverTimestamp() }),
  }
}

/** Devolve o id na hora (a cliente aparece na lista mesmo sem internet). */
export async function createClient(input: ClientInput): Promise<{ id: string; result: 'saved' | 'queued' }> {
  const data = clientFields(input)
  // Celular e @ do Instagram são únicos; nome do Facebook não.
  if (data.contactType === 'whatsapp' && data.phone) {
    const existing = await readQuery(query(col('clients'), where('phone', '==', data.phone), limit(1)))
    if (!existing.empty) throw new Error('Já existe um cadastro com este número de WhatsApp')
  }
  if (data.contactType === 'instagram' && data.instagram) {
    const existing = await readQuery(query(col('clients'), where('instagram', '==', data.instagram), limit(1)))
    if (!existing.empty) throw new Error('Já existe um cadastro com este Instagram')
  }
  const ref = doc(col('clients'))
  const result = await commit(() => setDoc(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))
  return { id: ref.id, result }
}

export function updateClient(id: string, input: ClientInput, previousConsent: Date | null = null) {
  return commit(() => updateDoc(tenantDoc('clients', id), { ...clientFields(input, previousConsent), updatedAt: serverTimestamp() }))
}

/**
 * Pedido de exclusão de uma cliente com histórico (LGPD): tira o nome, o contato e a ficha do cadastro,
 * o nome dos atendimentos e lançamentos dela e as observações dos atendimentos. Os valores ficam.
 * Tudo numa gravação só: ou muda tudo, ou nada.
 */
export async function anonymizeClient(client: Client) {
  const [apts, fins] = await Promise.all([
    readQuery(query(col('appointments'), where('clientId', '==', client.id))),
    readQuery(query(col('financials'), where('clientId', '==', client.id))),
  ])
  const names = [fullName(client), client.firstName, client.instagram ?? '', client.facebook ?? '']
  const plan = planAnonymize(
    names,
    apts.docs.map(d => ({ id: d.id })),
    fins.docs.map(d => ({ id: d.id, description: String(d.data().description ?? '') })),
  )
  const batch = writeBatch(db)
  batch.update(tenantDoc('clients', client.id), { ...anonymizedClientFields(), anonymizedAt: serverTimestamp(), updatedAt: serverTimestamp() })
  for (const a of plan.appointments) batch.update(tenantDoc('appointments', a.id), { ...a.fields, updatedAt: serverTimestamp() })
  for (const f of plan.financials) batch.update(tenantDoc('financials', f.id), f.fields)
  return commit(() => batch.commit())
}

// ─── Importar contatos ───────────────────────────────────────────────────────

/** Grava os contatos em lotes de até 450 (o limite do Firestore é 500 por gravação). */
export async function importClients(rows: ImportRow[], onProgress?: (done: number) => void): Promise<'saved' | 'queued'> {
  let result: 'saved' | 'queued' = 'saved'
  for (let i = 0; i < rows.length; i += 450) {
    const batch = writeBatch(db)
    for (const r of rows.slice(i, i + 450)) {
      batch.set(doc(col('clients')), {
        firstName: r.firstName, lastName: r.lastName, contactType: 'whatsapp', phone: r.phone, instagram: '', facebook: '',
        birthday: r.birthday, skinType: '', allergies: '', preferences: '', notes: '',
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    }
    if (await commit(() => batch.commit(), 20000) === 'queued') result = 'queued'
    onProgress?.(Math.min(rows.length, i + 450))
  }
  return result
}

// ─── Anotações com data ──────────────────────────────────────────────────────

// Cada anotação entra e sai sozinha (arrayUnion/arrayRemove), sem regravar a lista: assim uma
// anotação feita em outro aparelho, ou num aparelho sem internet, nunca apaga a outra.
const storedNote = (n: ClientNote) => ({ id: n.id, at: Timestamp.fromDate(n.at), text: n.text })

function changeLog(clientId: string, change: ReturnType<typeof arrayUnion>) {
  return commit(() => updateDoc(tenantDoc('clients', clientId), { log: change, updatedAt: serverTimestamp() }))
}

/** Anota no topo da lista (a data é a do aparelho, para funcionar sem internet). Passando de 100, as mais antigas saem. */
export async function addClientNote(client: Client, text: string) {
  const { added, dropped } = planAddNote(client.log ?? [], text, new Date(), doc(col('clients')).id)
  if (!added) return 'saved' as const
  const result = await changeLog(client.id, arrayUnion(storedNote(added)))
  if (dropped.length) changeLog(client.id, arrayRemove(...dropped.map(storedNote))).catch(() => { /* sai na próxima anotação */ })
  return result
}

export function deleteClientNote(client: Client, noteId: string) {
  const note = (client.log ?? []).find(n => n.id === noteId)
  if (!note) return Promise.resolve('saved' as const)
  return changeLog(client.id, arrayRemove(storedNote(note)))
}

/** Só exclui quem não tem atendimento: assim o histórico nunca fica sem dona. */
export async function deleteClient(id: string) {
  const apts = await readQuery(query(col('appointments'), where('clientId', '==', id), limit(1)))
  if (!apts.empty) throw new Error('Este cadastro tem atendimentos no histórico e por isso não pode ser excluído.')
  // Anota a exclusão: os outros aparelhos só pedem ao banco o que mudou (ver syncedClients.ts)
  const batch = writeBatch(db)
  batch.delete(tenantDoc('clients', id))
  batch.set(tenantDoc('settings', DELETED_DOC), { v: { [id]: serverTimestamp() } }, { merge: true })
  return commit(() => batch.commit())
}

// ─── Serviços e formas de pagamento ──────────────────────────────────────────

export function saveService(input: { name: string; price: number; duration?: number | null }, id?: string) {
  const name = input.name.trim()
  if (!name) throw new Error('Informe o nome do serviço')
  if (!isValidMoney(input.price)) throw new Error('Informe um preço válido')
  if (input.duration != null && cleanDuration(input.duration) === null) throw new Error('A duração vai de 5 min a 12 h')
  const fields = { name, price: round2(input.price), duration: cleanDuration(input.duration) }
  if (id) return commit(() => updateDoc(tenantDoc('services', id), { ...fields, updatedAt: serverTimestamp() }))
  return commit(() => setDoc(doc(col('services')), { ...fields, active: true, createdAt: serverTimestamp() }))
}

/** Serviço novo, devolvendo o id (para já marcar no agendamento). */
export async function createService(input: { name: string; price: number; duration?: number | null }): Promise<{ id: string; result: 'saved' | 'queued' }> {
  const name = input.name.trim()
  if (!name) throw new Error('Informe o nome do serviço')
  if (!isValidMoney(input.price)) throw new Error('Informe um preço válido')
  if (input.duration != null && cleanDuration(input.duration) === null) throw new Error('A duração vai de 5 min a 12 h')
  const ref = doc(col('services'))
  const result = await commit(() => setDoc(ref, {
    name, price: round2(input.price), duration: cleanDuration(input.duration), active: true, createdAt: serverTimestamp(),
  }))
  return { id: ref.id, result }
}

/** Serviço sai da lista de escolha, mas continua no histórico. */
export function setServiceActive(id: string, active: boolean) {
  return commit(() => updateDoc(tenantDoc('services', id), { active, updatedAt: serverTimestamp() }))
}

export function savePaymentMethod(name: string, id?: string) {
  const clean = name.trim()
  if (!clean) throw new Error('Informe o nome da forma de pagamento')
  if (id) return commit(() => updateDoc(tenantDoc('paymentMethods', id), { name: clean, updatedAt: serverTimestamp() }))
  return commit(() => setDoc(doc(col('paymentMethods')), { name: clean, active: true, createdAt: serverTimestamp() }))
}

/** Espaço novo: grava as formas de pagamento iniciais de uma vez (ids fixos, sem repetir). */
export function createStarterPaymentMethods() {
  return commit(() => {
    const batch = writeBatch(db)
    for (const pm of STARTER_PAYMENT_METHODS) {
      batch.set(tenantDoc('paymentMethods', pm.id), { name: pm.name, active: true, createdAt: serverTimestamp() })
    }
    return batch.commit()
  })
}

/** Antes era excluída de vez e o histórico perdia o nome; agora só é desativada. */
export function setPaymentMethodActive(id: string, active: boolean) {
  return commit(() => updateDoc(tenantDoc('paymentMethods', id), { active, updatedAt: serverTimestamp() }))
}

// ─── Configurações ───────────────────────────────────────────────────────────

const SETTING_LABELS: Record<string, string> = {
  [SETTING_KEYS.interval]: 'Intervalo mínimo entre atendimentos (minutos)',
  [SETTING_KEYS.reminder]: 'Mensagem de lembrete (WhatsApp)',
  [SETTING_KEYS.winBack]: 'Mensagem para chamar de volta (WhatsApp)',
  [SETTING_KEYS.birthday]: 'Mensagem de aniversário (WhatsApp)',
  [SETTING_KEYS.workingHours]: 'Horário de trabalho e almoço',
  [SETTING_KEYS.publicTimes]: 'Minha página mostra os horários livres',
  [SETTING_KEYS.pix]: 'Chave Pix para pedir o sinal',
  [SETTING_KEYS.pageBooking]: 'Clientes pedem horário pela Minha página',
}

export function saveSetting(key: string, value: string) {
  return commit(() => setDoc(tenantDoc('settings', key), { value, label: SETTING_LABELS[key] ?? null }, { merge: true }))
}

// ─── Bloqueios da agenda ─────────────────────────────────────────────────────

export function saveBlock(input: { start: Date; end: Date; reason: string | null }) {
  const reason = input.reason?.trim().slice(0, BLOCK_REASON_MAX) || null
  return commit(() => setDoc(doc(col('blocks')), {
    start: Timestamp.fromDate(input.start), end: Timestamp.fromDate(input.end), reason, createdAt: serverTimestamp(),
  }))
}

export function deleteBlock(id: string) {
  return commit(() => deleteDoc(tenantDoc('blocks', id)))
}

/** Nome do espaço. O tipo vai só quando é o suporte: as regras recusam a profissional mudando o dela. */
export async function saveTenant(name: string, type?: TenantType) {
  return commit(() => updateDoc(tenantRoot(), { name: cleanTenantName(name), ...(type && { type }) }))
}

// ─── Atendimentos ────────────────────────────────────────────────────────────

export interface AppointmentInput {
  clientId: string
  clientName: string
  serviceId: string
  serviceName: string
  paymentMethodId: string | null
  date: Date
  value: number
  deposit: number
  /** Minutos que ocupa (null: vale o intervalo de Ajustes) */
  duration: number | null
  /** Mais de um serviço (null: só o serviceId) */
  services: { id: string; name: string; price: number; duration: number | null }[] | null
  notes: string | null
  status: AppointmentStatus
  /** Sessão de um pacote (null: atendimento avulso) */
  packageId?: string | null
}

export class ConflictError extends Error {
  constructor(public conflict: Appointment, public intervalMinutes: number) {
    super('Conflito de horário')
    this.name = 'ConflictError'
  }
}

export function validateAppointment(input: AppointmentInput) {
  if (!input.clientId) throw new Error('Escolha quem vai receber o atendimento')
  if (!input.serviceId) throw new Error('Escolha o serviço')
  if (!(input.date instanceof Date) || Number.isNaN(input.date.getTime())) throw new Error('Data ou horário inválido')
  if (!isValidMoney(input.value)) throw new Error('Informe um valor válido (pode ser 0)')
  if (!isValidMoney(input.deposit)) throw new Error('Informe um sinal válido')
  if (input.deposit > input.value) throw new Error('O sinal não pode ser maior que o valor')
}

/** Quanto antes do horário um atendimento pode ter começado e ainda estar ocupando (o maior permitido). */
const LONGEST_MS = 12 * 3600_000

/** Outro atendimento ocupando o mesmo tempo (lê no máximo 40 documentos, das 12 h antes até o fim deste). */
export async function checkConflict(
  date: Date, intervalMinutes: number, excludeId?: string, duration: number | null = null,
): Promise<Appointment | null> {
  const ownMs = (duration ?? Math.max(0, intervalMinutes)) * 60_000
  const snap = await readQuery(query(
    col('appointments'),
    where('date', '>', ts(new Date(date.getTime() - LONGEST_MS))),
    where('date', '<', ts(new Date(date.getTime() + Math.max(ownMs, 60_000)))),
    orderBy('date'),
    limit(40),
  ))
  const list = snap.docs.map(toAppointment).filter((a): a is Appointment => !!a)
  return findConflict(date, list, intervalMinutes, excludeId, duration)
}

async function readLinkedFinancials(appointmentId: string): Promise<LinkedFinancial[]> {
  const snap = await readQuery(query(col('financials'), where('appointmentId', '==', appointmentId)))
  return snap.docs
    .map(toFinancial)
    .filter((f): f is Financial => !!f)
    .map(f => ({
      id: f.id, kind: f.kind, value: f.value, date: f.date,
      paymentMethodId: f.paymentMethodId, description: f.description, clientId: f.clientId,
    }))
}

function applyFinancialOps(batch: WriteBatch, ops: FinancialOp[]) {
  for (const op of ops) {
    if (op.op === 'create') {
      batch.set(doc(col('financials')), { ...op.fields, date: ts(op.fields.date), createdAt: serverTimestamp() })
    } else if (op.op === 'update') {
      const { date, ...rest } = op.fields
      batch.update(tenantDoc('financials', op.id), {
        ...rest,
        ...(date ? { date: ts(date) } : {}),
        updatedAt: serverTimestamp(),
      })
    } else {
      batch.delete(tenantDoc('financials', op.id))
    }
  }
}

/**
 * Cria ou edita um atendimento e acerta a receita dele na mesma gravação (tudo ou nada).
 * O conflito de horário só é conferido para horários futuros ainda sem desfecho.
 */
export async function saveAppointment(
  input: AppointmentInput,
  opts: { id?: string; force?: boolean; intervalMinutes: number },
): Promise<{ id: string; result: 'saved' | 'queued' }> {
  validateAppointment(input)
  const now = new Date()
  if (!opts.force && isOpen(input.status) && input.date.getTime() >= now.getTime()) {
    const conflict = await checkConflict(input.date, opts.intervalMinutes, opts.id, input.duration)
    if (conflict) throw new ConflictError(conflict, opts.intervalMinutes)
  }

  const ref = opts.id ? tenantDoc('appointments', opts.id) : doc(col('appointments'))
  const before = opts.id ? await readAppointment(opts.id) : null
  const linked = opts.id ? await readLinkedFinancials(opts.id) : []
  const ops = planAppointmentFinancials({ id: ref.id, ...input }, linked, now)

  const fields = {
    clientId: input.clientId,
    clientName: input.clientName,
    serviceId: input.serviceId,
    serviceName: input.serviceName,
    paymentMethodId: input.paymentMethodId,
    date: ts(input.date),
    duration: cleanDuration(input.duration),
    services: input.services && input.services.length > 1 ? input.services.map(s => ({ ...s, price: round2(s.price) })) : null,
    value: round2(input.value),
    deposit: round2(input.deposit),
    notes: input.notes?.trim() || null,
    status: input.status,
    packageId: input.packageId || null,
    updatedAt: serverTimestamp(),
  }
  const batch = writeBatch(db)
  if (opts.id) batch.update(ref, fields)
  else batch.set(ref, { ...fields, createdAt: serverTimestamp() })
  applyFinancialOps(batch, ops)
  const result = await commit(() => batch.commit())
  if (touchesVisits(before, input)) refreshVisits([before?.clientId, input.clientId])
  return { id: ref.id, result }
}

/** Feito, Faltou, Confirmou, Cancelado ou de volta para Agendado, com a receita acompanhando. */
export async function setAppointmentStatus(apt: SyncAppointment, status: AppointmentStatus) {
  const ops = planAppointmentFinancials({ ...apt, status }, await readLinkedFinancials(apt.id), new Date())
  const batch = writeBatch(db)
  batch.update(tenantDoc('appointments', apt.id), { status, updatedAt: serverTimestamp() })
  applyFinancialOps(batch, ops)
  const result = await commit(() => batch.commit())
  if (touchesVisits(apt, { status })) refreshVisits([apt.clientId])
  return result
}

export async function setAppointmentPayment(apt: SyncAppointment, paymentMethodId: string | null) {
  const ops = planAppointmentFinancials({ ...apt, paymentMethodId }, await readLinkedFinancials(apt.id), new Date())
  const batch = writeBatch(db)
  batch.update(tenantDoc('appointments', apt.id), { paymentMethodId, updatedAt: serverTimestamp() })
  applyFinancialOps(batch, ops)
  return commit(() => batch.commit())
}

/** O sinal chegou (pelo Pix, por exemplo): grava o valor e a receita do sinal entra no Caixa. */
export async function setAppointmentDeposit(apt: SyncAppointment, deposit: number) {
  if (!isValidMoney(deposit) || deposit <= 0) throw new Error('Informe um sinal válido')
  if (deposit > apt.value) throw new Error('O sinal não pode ser maior que o valor')
  const ops = planAppointmentFinancials({ ...apt, deposit }, await readLinkedFinancials(apt.id), new Date())
  const batch = writeBatch(db)
  batch.update(tenantDoc('appointments', apt.id), { deposit: round2(deposit), updatedAt: serverTimestamp() })
  applyFinancialOps(batch, ops)
  return commit(() => batch.commit())
}

/** Apaga o atendimento e as receitas dele (sinal e restante). */
export async function deleteAppointment(id: string) {
  const before = await readAppointment(id)
  const linked = await readQuery(query(col('financials'), where('appointmentId', '==', id)))
  const batch = writeBatch(db)
  batch.delete(tenantDoc('appointments', id))
  linked.docs.forEach(d => batch.delete(d.ref))
  // Anota a exclusão: os outros aparelhos só pedem ao banco o que mudou (ver lib/agenda.tsx)
  batch.set(tenantDoc('settings', DELETED_DOC), { v: { [id]: serverTimestamp() } }, { merge: true })
  const result = await commit(() => batch.commit())
  if (touchesVisits(before, null)) refreshVisits([before?.clientId])
  return result
}

/** O atendimento como está agora: do cache do aparelho quando já está lá (sem leitura cobrada). */
async function readAppointment(id: string): Promise<Appointment | null> {
  const ref = tenantDoc('appointments', id)
  try {
    const cached = await getDocFromCache(ref)
    if (cached.exists()) return toAppointment(cached)
  } catch { /* fora do cache */ }
  try {
    return toAppointment(await getDoc(ref))
  } catch {
    return null
  }
}

// ─── Contagem de visitas (Chamar de volta) ───────────────────────────────────

/**
 * Refaz a linha de cada cliente na contagem, lendo só os atendimentos dela. Roda depois da gravação
 * e nunca derruba quem chamou: se falhar, a recontagem do mês corrige.
 */
function refreshVisits(clientIds: (string | null | undefined)[]) {
  const ids = [...new Set(clientIds.filter((id): id is string => !!id))]
  if (!ids.length || isReadOnly()) return
  void Promise.all(ids.map(async id => {
    const snap = await readQuery(queries.clientAppointments(id))
    const apts = snap.docs.map(toAppointment).filter((a): a is Appointment => !!a)
    const row = encodeVisit(visitStats(apts).get(id) ?? { count: 0, total: 0, last: null })
    return [id, row ?? deleteField()] as const
  })).then(rows => commit(() => setDoc(tenantDoc('settings', VISITS_DOC), { v: Object.fromEntries(rows) }, { merge: true })))
    .catch(err => console.error('Contagem de visitas não atualizada', err))
}

/**
 * Refaz a contagem do zero com todos os atendimentos feitos e grava (menos para o suporte).
 * Só grava o que veio do servidor: o cache do aparelho pode ter só uma parte dos atendimentos.
 */
export async function recountVisits(save: boolean): Promise<Map<string, VisitStats>> {
  const snap = await readQuery(queries.completedAppointments())
  const stats = visitStats(snap.docs.map(toAppointment).filter((a): a is Appointment => !!a))
  if (save && !snap.metadata.fromCache && !isReadOnly()) {
    commit(() => setDoc(tenantDoc('settings', VISITS_DOC), { v: encodeVisits(stats), countedAt: serverTimestamp() }))
      .catch(err => console.error('Contagem de visitas não gravada', err))
  }
  return stats
}

// ─── Lançamentos avulsos ─────────────────────────────────────────────────────

export interface EntryInput {
  type: FinancialType
  description: string
  value: number
  day: Date
  category: string | null
  paymentMethodId: string | null
}

export function saveEntry(input: EntryInput, id?: string) {
  const description = input.description.trim()
  if (!description) throw new Error('Informe a descrição')
  if (!isValidMoney(input.value) || input.value <= 0) throw new Error('Informe um valor maior que zero')
  if (Number.isNaN(input.day.getTime())) throw new Error('Data inválida')
  const fields = {
    type: input.type,
    description,
    value: round2(input.value),
    date: ts(atNoon(input.day)), // meio-dia local: nunca cai no dia anterior
    category: input.category,
    paymentMethodId: input.paymentMethodId,
  }
  if (id) return commit(() => updateDoc(tenantDoc('financials', id), { ...fields, updatedAt: serverTimestamp() }))
  return commit(() => setDoc(doc(col('financials')), { ...fields, clientId: null, appointmentId: null, createdAt: serverTimestamp() }))
}

export function deleteEntry(id: string) {
  return commit(() => deleteDoc(tenantDoc('financials', id)))
}

// ─── Compras (geram a saída no Caixa) ────────────────────────────────────────

export interface PurchaseInput {
  name: string
  value: number
  day: Date
  category: string | null
  notes: string | null
  /** Unidades (na compra nova: quantas vieram; na edição: quantas restam). null = sem estoque */
  quantity?: number | null
  minQuantity?: number | null
}

export function savePurchase(input: PurchaseInput, item?: InventoryItem) {
  const name = input.name.trim()
  if (!name) throw new Error('Informe o produto')
  if (!isValidMoney(input.value) || input.value <= 0) throw new Error('Informe um valor maior que zero')
  if (Number.isNaN(input.day.getTime())) throw new Error('Data inválida')
  const date = ts(atNoon(input.day))
  const value = round2(input.value)
  const expense = {
    type: 'EXPENSE', description: `Compra: ${name}`, value, date,
    category: input.category || 'Estoque', paymentMethodId: null,
  }
  const batch = writeBatch(db)
  const itemRef = item ? tenantDoc('inventory', item.id) : doc(col('inventory'))
  const finRef = item?.financialId ? tenantDoc('financials', item.financialId) : doc(col('financials'))
  const fields = {
    name, value, purchaseDate: date, category: input.category, notes: input.notes?.trim() || null, financialId: finRef.id,
    quantity: cleanQuantity(input.quantity), minQuantity: cleanQuantity(input.minQuantity),
  }
  if (item) batch.update(itemRef, { ...fields, updatedAt: serverTimestamp() })
  else batch.set(itemRef, { ...fields, createdAt: serverTimestamp() })
  if (item?.financialId) {
    // merge: recria a saída se ela tiver sido apagada no Caixa
    batch.set(finRef, { ...expense, inventoryId: itemRef.id, updatedAt: serverTimestamp() }, { merge: true })
  } else {
    batch.set(finRef, { ...expense, inventoryId: itemRef.id, createdAt: serverTimestamp() })
  }
  return commit(() => batch.commit())
}

// ─── Pacotes de sessões ──────────────────────────────────────────────────────

export interface PackageInput {
  clientId: string
  clientName: string
  serviceId: string
  serviceName: string
  total: number
  price: number
  paymentMethodId: string | null
  soldAt: Date
  expiresAt: Date | null
  notes: string | null
}

/** Vende o pacote: o valor entra no Caixa no dia da venda; as sessões depois saem com valor 0. */
export function savePackage(input: PackageInput) {
  if (!input.clientId) throw new Error('Escolha a cliente')
  if (!input.serviceId) throw new Error('Escolha o serviço')
  if (!validSessions(input.total)) throw new Error(`O pacote vai de 1 a ${PACKAGE_MAX_SESSIONS} sessões`)
  if (!isValidMoney(input.price)) throw new Error('Informe um valor válido')
  if (Number.isNaN(input.soldAt.getTime())) throw new Error('Data inválida')
  if (input.expiresAt && input.expiresAt.getTime() < input.soldAt.getTime()) throw new Error('A validade não pode ser antes da venda')
  const batch = writeBatch(db)
  const ref = doc(col('packages'))
  const price = round2(input.price)
  const finRef = price > 0 ? doc(col('financials')) : null
  batch.set(ref, {
    clientId: input.clientId, clientName: input.clientName, serviceId: input.serviceId, serviceName: input.serviceName,
    total: input.total, price, paymentMethodId: input.paymentMethodId, soldAt: ts(input.soldAt),
    expiresAt: input.expiresAt ? ts(input.expiresAt) : null, notes: input.notes?.trim() || null,
    financialId: finRef?.id ?? null, createdAt: serverTimestamp(),
  })
  if (finRef) {
    batch.set(finRef, {
      type: 'INCOME', kind: null, clientId: input.clientId, appointmentId: null, inventoryId: null, packageId: ref.id,
      paymentMethodId: input.paymentMethodId, description: `Pacote ${input.total}x ${input.serviceName} - ${input.clientName}`,
      value: price, date: ts(input.soldAt), category: 'Pacote', createdAt: serverTimestamp(),
    })
  }
  return commit(() => batch.commit())
}

/** Apaga o pacote e a receita da venda. Só para pacote sem nenhum atendimento ligado (a tela confere). */
export function deletePackage(pkg: Package) {
  const batch = writeBatch(db)
  batch.delete(tenantDoc('packages', pkg.id))
  if (pkg.financialId) batch.delete(tenantDoc('financials', pkg.financialId))
  return commit(() => batch.commit())
}

/**
 * "Usei 1": baixa uma unidade da compra. Desconta no banco (increment), e não a partir do que o
 * aparelho viu: duas baixas ao mesmo tempo, ou uma feita sem internet, contam as duas.
 */
export function takeOneUnit(item: Pick<InventoryItem, 'id' | 'quantity'>) {
  if (!item.quantity || item.quantity <= 0) return Promise.reject(new Error('Este produto já acabou'))
  return commit(() => updateDoc(tenantDoc('inventory', item.id), { quantity: increment(-1), updatedAt: serverTimestamp() }))
}

export function deletePurchase(item: InventoryItem) {
  const batch = writeBatch(db)
  batch.delete(tenantDoc('inventory', item.id))
  if (item.financialId) batch.delete(tenantDoc('financials', item.financialId))
  // Anota a exclusão: os outros aparelhos só pedem ao banco o que mudou (ver lib/live.ts, useInventory)
  batch.set(tenantDoc('settings', DELETED_DOC), { v: { [item.id]: serverTimestamp() } }, { merge: true })
  return commit(() => batch.commit())
}
