/**
 * Avisos no celular (Web Push), sem custo: o servidor das páginas guarda a inscrição de cada aparelho
 * e manda o aviso. Usado pelo app e pelo servidor (pasta pagina/).
 *
 * - Pedido novo pela Minha página: na hora.
 * O servidor das páginas também usa este arquivo: só tipos podem ser importados aqui.
 *
 * - Às 9h: quantas clientes de amanhã ainda não confirmaram. O app conta com os atendimentos que já
 *   leu e manda só os números de cada dia (nunca nomes), então não gasta leituras do Firestore.
 */
import type { Appointment } from '@/types'
import type { TimeParts } from './publicTimes'

/** Dias à frente que o app conta. */
export const NOTICE_DAYS = 7
/** Aparelhos por conta; o mais antigo sai quando passa disso. */
export const NOTICE_MAX_DEVICES = 5

/** Serviços de aviso dos navegadores. Outro endereço é recusado (o servidor não chama qualquer site). */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge e Samsung no Android
  /^(.+\.)?push\.apple\.com$/, // Safari no iPhone e no Mac
  /^(.+\.)?push\.services\.mozilla\.com$/, // Firefox
  /^[a-z0-9.-]+\.notify\.windows\.com$/, // Edge no Windows
]

export interface NoticeSubscription {
  endpoint: string
  /** Chave pública do aparelho, base64url (65 bytes) */
  p256dh: string
  /** Segredo do aparelho, base64url (16 bytes) */
  auth: string
}

const B64URL = /^[A-Za-z0-9_-]+$/
const bytes = (value: string) => Math.floor(value.length * 3 / 4)

/** Confere a inscrição que o navegador deu (PushSubscription.toJSON()). */
export function cleanSubscription(raw: unknown): NoticeSubscription {
  const data = (raw ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
  const fail = () => { throw new Error('Este aparelho não deu um endereço de aviso válido.') }
  if (typeof data.endpoint !== 'string' || data.endpoint.length > 1000) return fail()
  let url: URL
  try { url = new URL(data.endpoint) } catch { return fail() }
  if (url.protocol !== 'https:' || url.port || url.username || !PUSH_HOSTS.some(host => host.test(url.hostname))) return fail()
  const p256dh = data.keys?.p256dh, auth = data.keys?.auth
  if (typeof p256dh !== 'string' || !B64URL.test(p256dh) || bytes(p256dh) !== 65) return fail()
  if (typeof auth !== 'string' || !B64URL.test(auth) || bytes(auth) !== 16) return fail()
  return { endpoint: url.href, p256dh, auth }
}

/** Dia (aaaa-mm-dd) no relógio do aparelho. */
const dayOf = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** Quantas clientes ainda sem confirmar em cada um dos próximos dias. Só números. */
export function dayCounts(appointments: Pick<Appointment, 'date' | 'status'>[], now: Date): Record<string, number> {
  const counts: Record<string, number> = {}
  // Do começo de amanhã até o fim do último dia contado
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const last = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1 + NOTICE_DAYS)
  for (const apt of appointments) {
    if (apt.status !== 'SCHEDULED' || apt.date < first || apt.date >= last) continue
    const day = dayOf(apt.date)
    counts[day] = (counts[day] ?? 0) + 1
  }
  return counts
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/

/** Confere os números que o app mandou. */
export function cleanCounts(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Contagem fora do formato.')
  const entries = Object.entries(raw as Record<string, unknown>)
  if (entries.length > NOTICE_DAYS + 7) throw new Error('Contagem com dias demais.')
  const counts: Record<string, number> = {}
  for (const [day, n] of entries) {
    if (!DAY_KEY.test(day) || !Number.isInteger(n) || (n as number) < 0 || (n as number) > 200) throw new Error('Contagem fora do formato.')
    if (n) counts[day] = n as number
  }
  return counts
}

/** O dia seguinte no horário de Brasília (a hora em que o aviso das 9h sai). */
export function tomorrowInBrazil(now: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(now))
  const [y, m, d] = today.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
}

/** O que o aviso mostra. tag: um aviso novo do mesmo tipo troca o anterior em vez de empilhar. */
export interface Notice {
  title: string
  body: string
  /** Tela do app que abre ao tocar */
  url: string
  tag: string
  /** Número no ícone do app, onde o aparelho mostra */
  badge?: number
}

export function reminderNotice(count: number): Notice {
  return {
    title: 'Lembretes de amanhã',
    body: count === 1
      ? 'Amanhã você tem 1 cliente que ainda não confirmou. Toque para mandar o lembrete.'
      : `Amanhã você tem ${count} clientes que ainda não confirmaram. Toque para mandar os lembretes.`,
    url: '/dashboard',
    tag: 'lembrar-amanha',
  }
}

/** Mostra só o primeiro nome: o aviso aparece na tela bloqueada. */
export function requestNotice(request: { name: string; serviceName: string }, p: TimeParts, pending: number): Notice {
  const firstName = request.name.trim().split(/\s+/)[0] ?? ''
  return {
    title: pending > 1 ? `Pedidos de horário (${pending})` : 'Pedido de horário',
    body: `${firstName} pediu ${p.weekday.toLowerCase()}, ${p.date}, às ${p.time} · ${request.serviceName}. Toque para responder.`,
    url: '/dashboard',
    tag: 'pedido',
    badge: pending,
  }
}

export const testNotice = (platform: string): Notice => ({
  title: 'Avisos ligados',
  body: `É assim que os avisos do ${platform} vão chegar neste aparelho.`,
  url: '/settings?tab=avisos',
  tag: 'teste',
})
