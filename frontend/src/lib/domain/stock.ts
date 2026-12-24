/**
 * Estoque a partir das compras. Funções puras.
 *
 * Cada compra pode dizer quantas unidades vieram (quantity, que vai baixando com "Usei 1") e
 * com quantas o app deve avisar (minQuantity). Compras do mesmo produto (mesmo nome, sem ligar
 * para maiúsculas e acentos) somam. Compra sem quantidade fica fora do estoque, como sempre foi.
 */
import type { InventoryItem } from '@/types'
import { normalizeText } from './text'

export const STOCK_MAX = 9999

export interface Product {
  key: string
  /** Nome da compra mais recente */
  name: string
  quantity: number
  /** Avisar quando chegar nisso (o maior aviso entre as compras); null = sem aviso */
  min: number | null
  /** Compra de onde sai o próximo "Usei 1": a mais antiga que ainda tem unidade */
  nextId: string | null
}

/** Quantidade válida: inteiro de 0 a 9999; o resto vira sem quantidade. */
export function cleanQuantity(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isInteger(n) && n >= 0 && n <= STOCK_MAX ? n : null
}

/**
 * Quantidade lida do banco. Duas baixas ao mesmo tempo podem passar de zero (cada aparelho viu
 * uma unidade): abaixo de zero conta como acabou, e a compra continua no estoque.
 */
export function storedQuantity(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value < 0 ? 0 : cleanQuantity(value)
}

export function productKey(name: string): string {
  return normalizeText(name).replace(/\s+/g, ' ').trim()
}

export function products(items: InventoryItem[]): Product[] {
  const map = new Map<string, InventoryItem[]>()
  for (const i of items) {
    if (i.quantity == null) continue
    const key = productKey(i.name)
    map.set(key, [...(map.get(key) ?? []), i])
  }
  return [...map].map(([key, list]) => {
    const byDate = [...list].sort((a, b) => a.day.getTime() - b.day.getTime())
    const mins = list.map(i => i.minQuantity).filter((m): m is number => m != null)
    return {
      key,
      name: byDate[byDate.length - 1].name,
      quantity: list.reduce((sum, i) => sum + (i.quantity ?? 0), 0),
      min: mins.length ? Math.max(...mins) : null,
      nextId: byDate.find(i => (i.quantity ?? 0) > 0)?.id ?? null,
    }
  }).sort((a, b) => Number(isLow(b)) - Number(isLow(a)) || a.name.localeCompare(b.name, 'pt-BR'))
}

/** Chegou no mínimo (ou acabou, quando há aviso). */
export function isLow(p: Product): boolean {
  return p.min !== null && p.quantity <= p.min
}

export function lowStock(items: InventoryItem[]): Product[] {
  return products(items).filter(isLow)
}
