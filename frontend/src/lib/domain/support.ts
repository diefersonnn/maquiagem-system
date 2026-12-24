/** Modo suporte: regras puras, sem acesso ao banco. */
import { isValidMoney } from './money'
import { accessState } from './subscription'
import { normalizeText } from './text'
import { toTenantInfo, type TenantInfo } from './tenant'

/** Quanto vale cada entrada. As regras do Firestore têm o mesmo número. */
export const SUPPORT_HOURS = 8

export interface SupportSpace extends TenantInfo {
  id: string
  /** Conta dona do espaço, vazio se não houver */
  ownerUid: string
  ownerName: string
  ownerEmail: string
  /** Vencimento da assinatura (ver subscription.ts) */
  paidUntil: Date | null
  /** Preço mensal combinado, ou null para o preço normal */
  monthlyPrice: number | null
  /** Último acesso da profissional ao app (ver lastAccess.ts) */
  lastAccess: Date | null
}

type Row = { id: string; data: Record<string, unknown> }

const byName = (a: SupportSpace, b: SupportSpace) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

/** Junta cada espaço com a conta dona dele, em ordem alfabética. */
export function supportSpaces(tenants: Row[], users: Row[]): SupportSpace[] {
  const owners = new Map(users.filter(u => u.data.role === 'admin').map(u => [u.data.tenantId, u]))
  return tenants
    .map(t => {
      const owner = owners.get(t.id)
      return {
        id: t.id,
        ...toTenantInfo(t.data),
        ownerUid: owner?.id ?? '',
        ownerName: text(owner?.data.nome),
        ownerEmail: text(owner?.data.email),
        paidUntil: owner?.data.pagoAte instanceof Date ? owner.data.pagoAte : null,
        monthlyPrice: isValidMoney(owner?.data.precoMensal) && owner.data.precoMensal > 0 ? owner.data.precoMensal : null,
        lastAccess: owner?.data.ultimoAcesso instanceof Date ? owner.data.ultimoAcesso : null,
      }
    })
    .sort(byName)
}

/** Espaço recém-aprovado, posto no lugar certo sem ler a lista de novo. */
export function addSpace(spaces: SupportSpace[], space: SupportSpace): SupportSpace[] {
  return [...spaces, space].sort(byName)
}

/** Busca pelo nome do espaço, nome da profissional ou e-mail. */
export function filterSpaces(spaces: SupportSpace[], search: string): SupportSpace[] {
  const term = normalizeText(search)
  return term ? spaces.filter(s => normalizeText(`${s.name} ${s.ownerName} ${s.ownerEmail}`).includes(term)) : spaces
}

/** Filtros da lista do suporte pela situação da assinatura. */
export const SITUATION_FILTERS = {
  todos: 'Todos',
  vencendo: 'Vencem em 7 dias',
  vencidos: 'Vencidos',
  consulta: 'Só consulta',
} as const

export type SituationFilter = keyof typeof SITUATION_FILTERS

const WEEK = 7 * 86_400_000

/** O espaço entra no filtro? "Vencem em 7 dias" inclui o teste grátis acabando; conta sem vencimento só aparece em Todos. */
export function inSituation(space: SupportSpace, filter: SituationFilter, now: Date): boolean {
  if (filter === 'todos') return true
  const { paidUntil } = space
  if (!space.ownerUid || !paidUntil) return false
  const state = accessState(paidUntil, now)
  if (filter === 'vencidos') return state === 'late'
  if (filter === 'consulta') return state === 'readOnly'
  return paidUntil >= now && paidUntil.getTime() - now.getTime() <= WEEK
}

/** Espaço que o suporte abriu nesta aba. */
export interface SupportChoice {
  uid: string
  tenantId: string
  /** Hora da entrada, em milissegundos */
  at: number
}

/** Lê o que ficou guardado na aba. Não serve se for de outra conta ou se já venceu. */
export function readSupportChoice(raw: string | null, uid: string, now: number): SupportChoice | null {
  let value: Partial<SupportChoice> | null = null
  try { value = JSON.parse(raw ?? 'null') } catch { /* valor corrompido */ }
  if (!value || value.uid !== uid || typeof value.tenantId !== 'string' || typeof value.at !== 'number') return null
  const expired = now - value.at >= SUPPORT_HOURS * 3_600_000
  return expired ? null : { uid, tenantId: value.tenantId, at: value.at }
}
