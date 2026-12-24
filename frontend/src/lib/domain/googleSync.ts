/**
 * O que mandar ao Google Agenda: compara a agenda com o que este aparelho já mandou.
 * Funções puras; quem chama o servidor é lib/googleCalendar.ts.
 */
import type { AppointmentStatus } from '@/types'
import { isActive } from './status'

/** Atendimentos que vão ao Google: de ontem até 60 dias à frente. */
export const SYNC_PAST_DAYS = 1
export const SYNC_FUTURE_DAYS = 60
/** O servidor aceita até 20 por pedido. */
export const SYNC_BATCH = 20

export interface SyncSource {
  id: string
  date: Date
  duration?: number | null
  status: AppointmentStatus
  clientLabel: string
  serviceLabel: string
}

/** Como vai ao servidor (os nomes são os do servidor, em pagina/google.mjs). */
export interface SyncEvent {
  id: string
  inicio: string
  minutos: number
  cliente: string
  servico: string
}

/**
 * O que este aparelho já mandou, por atendimento: a "assinatura" do evento e quando começa (ms).
 * sig REMOVED: este aparelho já tirou do Google. sig DELETED: apagado aqui, falta tirar.
 */
export type SentMap = Record<string, { sig: string; start: number }>

/** Marcas que nenhum evento tem como assinatura: já saiu do Google, ou foi apagado aqui e ainda vai sair. */
export const REMOVED = '-'
export const DELETED = 'apagar'

export interface SyncPlan {
  send: SyncEvent[]
  remove: string[]
  /** Ids que saíram da janela (passaram) e só deixam de ser lembrados, sem mexer no Google */
  forget: string[]
}

export function toSyncEvent(apt: SyncSource, intervalMinutes: number): SyncEvent {
  const minutes = Math.min(Math.max(apt.duration || intervalMinutes || 60, 5), 24 * 60)
  return { id: apt.id, inicio: apt.date.toISOString(), minutos: minutes, cliente: apt.clientLabel, servico: apt.serviceLabel }
}

export const eventSig = (e: SyncEvent) => JSON.stringify([e.inicio, e.minutos, e.cliente, e.servico])

/**
 * apts: os atendimentos da janela. Ativos que mudaram (ou nunca foram) vão. Cancelados ou com falta
 * saem do Google, mesmo que outro aparelho tenha mandado (o servidor trata "não existe" como feito),
 * uma vez só por aparelho. Os que sumiram da agenda (apagados) saem enquanto estão na janela.
 */
export function planSync(apts: SyncSource[], sent: SentMap, now: Date, intervalMinutes: number): SyncPlan {
  const send: SyncEvent[] = []
  const remove: string[] = []
  const forget: string[] = []
  const seen = new Set<string>()
  for (const apt of apts) {
    seen.add(apt.id)
    if (isActive(apt.status)) {
      const event = toSyncEvent(apt, intervalMinutes)
      if (sent[apt.id]?.sig !== eventSig(event)) send.push(event)
    } else if (sent[apt.id]?.sig !== REMOVED) {
      remove.push(apt.id)
    }
  }
  const windowStart = now.getTime() - SYNC_PAST_DAYS * 86_400_000
  for (const [id, { sig, start }] of Object.entries(sent)) {
    if (seen.has(id)) continue
    if (start < windowStart) forget.push(id)
    else if (sig !== REMOVED) remove.push(id)
  }
  return { send, remove, forget }
}

/**
 * Cliente anonimizada: os eventos dela que ficaram para trás da janela (antes de ontem) nunca são
 * mandados de novo com o nome trocado, então saem do Google. Os da janela vão de novo sozinhos.
 */
export function oldEventIds(apts: { id: string; date: Date }[], now: Date): string[] {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - SYNC_PAST_DAYS)
  return apts.filter(a => a.date.getTime() < start.getTime()).map(a => a.id)
}

/** Atendimento apagado neste aparelho: na próxima sincronização, sai do Google, quem quer que o tenha mandado. */
export function markDeleted(sent: SentMap, id: string, start: Date): SentMap {
  return { ...sent, [id]: { sig: DELETED, start: start.getTime() } }
}

/** Pedidos de até SYNC_BATCH itens: primeiro os que saem, depois os que vão. */
export function batches(plan: Pick<SyncPlan, 'send' | 'remove'>): { eventos: SyncEvent[]; apagar: string[] }[] {
  const items: ({ kind: 'send'; event: SyncEvent } | { kind: 'remove'; id: string })[] = [
    ...plan.remove.map(id => ({ kind: 'remove' as const, id })),
    ...plan.send.map(event => ({ kind: 'send' as const, event })),
  ]
  const out: { eventos: SyncEvent[]; apagar: string[] }[] = []
  for (let i = 0; i < items.length; i += SYNC_BATCH) {
    const chunk = items.slice(i, i + SYNC_BATCH)
    out.push({
      eventos: chunk.flatMap(c => (c.kind === 'send' ? [c.event] : [])),
      apagar: chunk.flatMap(c => (c.kind === 'remove' ? [c.id] : [])),
    })
  }
  return out
}

/**
 * Atualiza o que foi mandado depois de um pedido, sem lembrar dos que falharam.
 * starts: quando começam os que saíram sem nunca terem sido mandados daqui, para esquecer depois.
 */
export function applyResult(
  sent: SentMap, batch: { eventos: SyncEvent[]; apagar: string[] }, failed: string[], starts: Record<string, number> = {},
): SentMap {
  const next = { ...sent }
  const bad = new Set(failed)
  for (const e of batch.eventos) if (!bad.has(e.id)) next[e.id] = { sig: eventSig(e), start: new Date(e.inicio).getTime() }
  for (const id of batch.apagar) if (!bad.has(id)) next[id] = { sig: REMOVED, start: sent[id]?.start ?? starts[id] ?? Date.now() }
  return next
}

/** Tempo que o servidor guarda a autorização do Google à espera do app. */
export const CONNECT_MINUTES = 10

/** Conexão começada neste aparelho: a ligação que o app confirma quando ela volta do Google. */
export interface PendingConnect {
  ligacao: string
  url: string
  desde: number
}

/** A conexão guardada, se ainda dá tempo de confirmar. */
export function freshConnect(raw: string | null, now: number): PendingConnect | null {
  if (!raw) return null
  try {
    const saved = JSON.parse(raw) as Partial<PendingConnect>
    if (typeof saved.ligacao !== 'string' || typeof saved.url !== 'string' || typeof saved.desde !== 'number') return null
    const age = now - saved.desde
    return age >= 0 && age < CONNECT_MINUTES * 60_000 ? { ligacao: saved.ligacao, url: saved.url, desde: saved.desde } : null
  } catch {
    return null
  }
}
