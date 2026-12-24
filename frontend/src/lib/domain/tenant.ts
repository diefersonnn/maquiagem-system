/**
 * Espaço de cada profissional (tenant): regras puras, sem acesso ao banco.
 *
 * Os dados de uma profissional ficam em tenants/{tenantId}/<coleção>, e o documento
 * users/{uid} diz qual é o espaço da conta. O suporte não tem espaço: escolhe qual abrir.
 */

/** Coleções dentro de cada espaço. As regras do Firestore têm a mesma lista. */
export const TENANT_COLLECTIONS = [
  'clients', 'appointments', 'financials', 'inventory', 'services', 'paymentMethods', 'settings', 'blocks', 'packages',
] as const

export type TenantCollection = typeof TENANT_COLLECTIONS[number]

/** Tipo do espaço: define os textos (ver tenantType.ts). */
export const TENANT_TYPES = ['maquiagem', 'estetica'] as const
export type TenantType = typeof TENANT_TYPES[number]

/** Limite também conferido pelas regras do Firestore. */
export const TENANT_NAME_MAX = 60

export interface TenantInfo {
  name: string
  type: TenantType
}

/** Lê tenants/{tenantId}. Tipo ausente ou desconhecido vale como maquiagem. */
export function toTenantInfo(data: Record<string, unknown> | null): TenantInfo {
  const type = TENANT_TYPES.find(t => t === data?.type) ?? 'maquiagem'
  return { name: typeof data?.name === 'string' ? data.name.trim() : '', type }
}

/** Nome digitado em Ajustes, sem espaços sobrando. Lança erro se não servir. */
export function cleanTenantName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, ' ')
  if (!name) throw new Error('Informe o nome do espaço')
  if (name.length > TENANT_NAME_MAX) throw new Error(`Use até ${TENANT_NAME_MAX} letras no nome do espaço`)
  return name
}

export type TenantAccess =
  | { kind: 'tenant'; tenantId: string }
  /** Conta de suporte: escolhe o espaço (ver support.ts) */
  | { kind: 'support'; name: string }
  /** O servidor confirmou: a conta não tem espaço. */
  | { kind: 'none' }
  /** Só a cópia do aparelho respondeu, e ela não sabe: é preciso esperar o servidor. */
  | { kind: 'unknown' }

/** Uma barra no id mudaria o caminho lido no banco. */
function isTenantId(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && !value.includes('/')
}

/** Lê users/{uid} (null = documento não existe) e diz qual espaço abrir. */
export function resolveTenantAccess(profile: Record<string, unknown> | null, fromCache: boolean): TenantAccess {
  if (profile?.role === 'admin' && isTenantId(profile.tenantId)) return { kind: 'tenant', tenantId: profile.tenantId }
  if (profile?.role === 'suporte') return { kind: 'support', name: typeof profile.nome === 'string' ? profile.nome : '' }
  return fromCache ? { kind: 'unknown' } : { kind: 'none' }
}

export function tenantPath(tenantId: string, name: TenantCollection, id?: string): string {
  if (!isTenantId(tenantId)) throw new Error('Espaço inválido')
  return `tenants/${tenantId}/${name}${id === undefined ? '' : `/${id}`}`
}

/** Chave do localStorage separada por espaço, para duas contas no mesmo aparelho. */
export function tenantStorageKey(tenantId: string, name: string): string {
  return `blush:${name}:${tenantId}`
}
