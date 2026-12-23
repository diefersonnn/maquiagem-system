/** Clientes: busca, visitas, quem chamar de volta e aniversários. Funções puras. */
import type { AppointmentStatus, Client } from '@/types'
import { daysBetween } from './dates'
import { round2, safeMoney } from './money'
import { normalizeText, onlyDigits } from './text'

export const SKIN_TYPES = ['Seca', 'Normal', 'Mista', 'Oleosa', 'Sensível']

/** Dias sem vir a partir dos quais vale chamar a cliente de volta. */
export const WIN_BACK_DAYS = 60

/**
 * Data da autorização para anotar alergias, que é informação de saúde (dado sensível na LGPD).
 * - Sem alergia anotada: não guarda autorização ('clear').
 * - Com alergia e sem a marcação: não salva ('missing').
 * - Já autorizada antes: mantém a data antiga ('keep'); primeira vez: grava agora ('now').
 */
export function healthConsent(allergies: string, authorized: boolean, previous: Date | null | undefined): 'clear' | 'missing' | 'keep' | 'now' {
  if (!allergies.trim()) return 'clear'
  if (!authorized) return 'missing'
  return previous ? 'keep' : 'now'
}

export function fullName(c: { firstName?: string | null; lastName?: string | null } | null | undefined): string {
  return [c?.firstName, c?.lastName].map(s => (s ?? '').trim()).filter(Boolean).join(' ')
}

/** Nome e inicial do sobrenome, para caber num atalho: "Ana Beatriz A.". Pula "de", "da", "dos". */
export function shortName(c: { firstName?: string | null; lastName?: string | null }): string {
  const last = (c.lastName ?? '').trim().split(/\s+/).find(w => !/^(de|da|do|das|dos|e)$/i.test(w))
  return [(c.firstName ?? '').trim(), last && `${last[0].toUpperCase()}.`].filter(Boolean).join(' ')
}

/** Busca por nome (sem acento, em qualquer ordem), telefone, @ do Instagram ou nome no Facebook. */
export function matchesClient(c: Client, query: string): boolean {
  const q = normalizeText(query)
  if (!q) return true
  const name = normalizeText(fullName(c))
  if (q.split(/\s+/).every(word => name.includes(word))) return true
  const digits = onlyDigits(query)
  if (digits.length >= 3 && onlyDigits(c.phone ?? '').includes(digits)) return true
  const handle = q.replace(/^@/, '')
  if (handle && (c.instagram ?? '').toLowerCase().replace(/^@/, '').includes(handle)) return true
  if (c.facebook && normalizeText(c.facebook).includes(q)) return true
  return false
}

/** Resultado da busca: quem começa com o termo vem primeiro, depois em ordem alfabética. */
export function searchClients(clients: Client[], query: string, max = Infinity): Client[] {
  const q = normalizeText(query)
  const found = clients.filter(c => matchesClient(c, query))
  if (q) {
    found.sort((a, b) => {
      const sa = normalizeText(fullName(a)).startsWith(q) ? 0 : 1
      const sb = normalizeText(fullName(b)).startsWith(q) ? 0 : 1
      return sa - sb || compareClients(a, b)
    })
  }
  return found.slice(0, max)
}

export function compareClients(a: Client, b: Client): number {
  return fullName(a).localeCompare(fullName(b), 'pt-BR', { sensitivity: 'base' })
}

export interface VisitStats {
  count: number
  total: number
  last: Date | null
}

/** Visitas por cliente, contando só atendimentos Feitos. */
export function visitStats(
  apts: { clientId: string; date: Date; value: number; status: AppointmentStatus }[],
): Map<string, VisitStats> {
  const map = new Map<string, VisitStats>()
  for (const a of apts) {
    if (a.status !== 'COMPLETED' || !a.clientId) continue
    const s = map.get(a.clientId) ?? { count: 0, total: 0, last: null }
    s.count++
    s.total = round2(s.total + safeMoney(a.value))
    if (!s.last || a.date.getTime() > s.last.getTime()) s.last = a.date
    map.set(a.clientId, s)
  }
  return map
}

/**
 * Quem não vem há `minDays` dias ou mais (e não tem horário marcado), dos que sumiram
 * há menos tempo para os mais antigos: quanto mais recente, mais fácil de voltar.
 */
export function winBackList(
  clients: Client[],
  stats: Map<string, VisitStats>,
  now: Date,
  opts: { minDays?: number; exclude?: Set<string> } = {},
): { client: Client; stats: VisitStats; days: number }[] {
  const { minDays = WIN_BACK_DAYS, exclude } = opts
  const out: { client: Client; stats: VisitStats; days: number }[] = []
  for (const client of clients) {
    const s = stats.get(client.id)
    if (!s?.last || exclude?.has(client.id)) continue
    const days = daysBetween(s.last, now)
    if (days >= minDays) out.push({ client, stats: s, days })
  }
  return out.sort((a, b) => a.days - b.days || b.stats.count - a.stats.count)
}

// ─── Aniversário (guardado como 'MM-DD', sem ano) ────────────────────────────

export function parseBirthday(value?: string | null): { month: number; day: number } | null {
  const m = /^(\d{2})-(\d{2})$/.exec((value ?? '').trim())
  if (!m) return null
  const month = Number(m[1])
  const day = Number(m[2])
  const probe = new Date(2024, month - 1, day) // 2024 é bissexto: aceita 29/02
  if (month < 1 || month > 12 || probe.getMonth() !== month - 1 || probe.getDate() !== day) return null
  return { month, day }
}

export function toBirthday(day: number, month: number): string {
  return `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** 'MM-DD' → "03/01" (dia/mês) */
export function formatBirthday(value?: string | null): string {
  const b = parseBirthday(value)
  return b ? `${String(b.day).padStart(2, '0')}/${String(b.month).padStart(2, '0')}` : ''
}

export function isBirthdayToday(value: string | null | undefined, now: Date): boolean {
  const b = parseBirthday(value)
  return !!b && b.month === now.getMonth() + 1 && b.day === now.getDate()
}

/** Aniversariantes de um mês (1 a 12), em ordem de dia. */
export function birthdaysInMonth(clients: Client[], month: number): { client: Client; day: number }[] {
  return clients
    .map(client => ({ client, b: parseBirthday(client.birthday) }))
    .filter((x): x is { client: Client; b: { month: number; day: number } } => !!x.b && x.b.month === month)
    .map(x => ({ client: x.client, day: x.b.day }))
    .sort((a, b) => a.day - b.day || compareClients(a.client, b.client))
}
