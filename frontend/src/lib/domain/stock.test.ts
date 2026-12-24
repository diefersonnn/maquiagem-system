import { describe, expect, it } from 'vitest'
import type { InventoryItem } from '@/types'
import { cleanQuantity, isLow, storedQuantity, lowStock, products } from './stock'

const item = (id: string, name: string, d: number, quantity: number | null, minQuantity: number | null = null): InventoryItem => ({
  id, name, value: 10, purchaseDate: new Date(2026, 11, d), day: new Date(2026, 11, d), notes: null, category: null,
  financialId: null, createdAt: null, quantity, minQuantity,
})

describe('estoque', () => {
  it('quantidade válida', () => {
    expect(cleanQuantity(3)).toBe(3)
    expect(cleanQuantity('12')).toBe(12)
    expect(cleanQuantity('')).toBeNull()
    expect(cleanQuantity(-1)).toBeNull()
    expect(cleanQuantity(1.5)).toBeNull()
    expect(storedQuantity(-1)).toBe(0)
    expect(storedQuantity(4)).toBe(4)
    expect(storedQuantity(null)).toBeNull()
    expect(storedQuantity(-1.5)).toBeNull()
    expect(cleanQuantity(10000)).toBeNull()
  })

  it('soma as compras do mesmo produto e desconta da mais antiga', () => {
    const list = products([
      item('a', 'Base Líquida', 1, 0, 2),
      item('b', 'base liquida', 5, 3, 1),
      item('c', 'Base  Líquida', 3, 1),
      item('d', 'Cílios', 2, null),
    ])
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ name: 'base liquida', quantity: 4, min: 2, nextId: 'c' })
    expect(isLow(list[0])).toBe(false)
  })

  it('avisa só quem tem mínimo e chegou nele, primeiro na lista', () => {
    const all = [item('a', 'Pó', 1, 1, 1), item('b', 'Batom', 1, 5), item('c', 'Algodão', 1, 0, 0)]
    expect(lowStock(all).map(p => p.name)).toEqual(['Algodão', 'Pó'])
    expect(products(all).map(p => p.name)).toEqual(['Algodão', 'Pó', 'Batom'])
    expect(products(all).find(p => p.name === 'Algodão')?.nextId).toBeNull()
  })
})
