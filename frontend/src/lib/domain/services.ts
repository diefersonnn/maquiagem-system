/** Mais de um serviço no mesmo atendimento (maquiagem + penteado). Funções puras. */

import { normalizeText } from './text'

export interface ServiceItem {
  id: string
  name: string
  price: number
  /** Minutos; sem duração, conta o intervalo de Ajustes */
  duration?: number | null
}

/**
 * O atendimento com vários serviços: o primeiro vira o `serviceId` (o Resumo e o histórico antigos
 * continuam funcionando), os nomes juntos viram o `serviceName`, e preço e duração somam.
 * Duração: soma as conhecidas, contando o intervalo para quem não tem; nenhuma conhecida, sem duração.
 */
export function combineServices(items: ServiceItem[], intervalMinutes: number) {
  if (items.length === 0) return null
  const known = items.filter(i => i.duration && i.duration > 0)
  const duration = known.length === 0
    ? null
    : items.reduce((sum, i) => sum + (i.duration && i.duration > 0 ? i.duration : Math.max(0, intervalMinutes)), 0)
  return {
    serviceId: items[0].id,
    serviceName: items.map(i => i.name).join(' + '),
    price: Math.round(items.reduce((sum, i) => sum + i.price, 0) * 100) / 100,
    duration: duration ? Math.min(duration, 720) : null,
    /** Só guarda a lista quando há mais de um: com um só, o atendimento fica igual aos de sempre */
    services: items.length > 1 ? items.map(i => ({ id: i.id, name: i.name, price: i.price, duration: i.duration ?? null })) : null,
  }
}

/** Marca ou desmarca um serviço, mantendo a ordem em que foram escolhidos. */
export function toggleService(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id]
}

/** Serviço com o mesmo nome (sem diferença de acento, maiúscula ou espaços), para não cadastrar duas vezes. */
export function findSameName<T extends { id: string; name: string }>(services: T[], name: string, exceptId?: string): T | null {
  const key = nameKey(name)
  if (!key) return null
  return services.find(s => s.id !== exceptId && nameKey(s.name) === key) ?? null
}

const nameKey = (name: string) => normalizeText(name).replace(/\s+/g, ' ').trim()

/**
 * Sugestões que ainda não estão cadastradas (nem desativadas), só enquanto ela tem menos de 3 serviços:
 * depois disso, a lista já é dela.
 */
export function pendingSuggestions<T extends { name: string }>(suggestions: T[], services: { name: string }[]): T[] {
  if (services.length >= 3) return []
  const taken = new Set(services.map(s => nameKey(s.name)))
  return suggestions.filter(s => !taken.has(nameKey(s.name)))
}
