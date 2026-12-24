import { describe, expect, it } from 'vitest'
import { combineServices, findSameName, pendingSuggestions, toggleService } from './services'

const make = { id: 'm', name: 'Maquiagem', price: 180, duration: 60 }
const hair = { id: 'p', name: 'Penteado', price: 120.5, duration: 45 }
const brow = { id: 's', name: 'Sobrancelha', price: 40 }

describe('combineServices', () => {
  it('um só: igual a hoje, sem lista', () => {
    expect(combineServices([make], 30)).toEqual({ serviceId: 'm', serviceName: 'Maquiagem', price: 180, duration: 60, services: null })
  })
  it('vários: soma preço e duração, junta os nomes e guarda a lista', () => {
    const c = combineServices([make, hair], 30)!
    expect(c.serviceId).toBe('m')
    expect(c.serviceName).toBe('Maquiagem + Penteado')
    expect(c.price).toBe(300.5)
    expect(c.duration).toBe(105)
    expect(c.services).toHaveLength(2)
  })
  it('serviço sem duração conta o intervalo; nenhum com duração, sem duração', () => {
    expect(combineServices([make, brow], 30)!.duration).toBe(90)
    expect(combineServices([brow, { ...brow, id: 's2' }], 30)!.duration).toBeNull()
  })
  it('nada escolhido', () => {
    expect(combineServices([], 30)).toBeNull()
  })
})

describe('toggleService', () => {
  it('marca no fim e desmarca', () => {
    expect(toggleService(['a'], 'b')).toEqual(['a', 'b'])
    expect(toggleService(['a', 'b'], 'a')).toEqual(['b'])
  })
})

describe('findSameName', () => {
  it('acha o mesmo nome sem olhar acento, maiúscula e espaços', () => {
    expect(findSameName([make, hair], '  maquiagem ')?.id).toBe('m')
    expect(findSameName([{ id: 'x', name: 'Maquiagem Noiva' }], 'maquiagem  noiva')?.id).toBe('x')
    expect(findSameName([{ id: 'x', name: 'Depilação' }], 'depilacao')?.id).toBe('x')
  })
  it('nome diferente, vazio ou o próprio serviço', () => {
    expect(findSameName([make], 'Maquiagem social')).toBeNull()
    expect(findSameName([make], '   ')).toBeNull()
    expect(findSameName([make], 'Maquiagem', 'm')).toBeNull()
  })
})

describe('pendingSuggestions', () => {
  const sugestoes = [{ name: 'Maquiagem social' }, { name: 'Penteado' }, { name: 'Babyliss' }]
  it('lista vazia: todas', () => {
    expect(pendingSuggestions(sugestoes, [])).toHaveLength(3)
  })
  it('tira as já cadastradas, sem olhar acento e maiúscula', () => {
    expect(pendingSuggestions(sugestoes, [{ name: 'penteado ' }]).map(s => s.name)).toEqual(['Maquiagem social', 'Babyliss'])
  })
  it('com 3 serviços ou mais, nenhuma', () => {
    expect(pendingSuggestions(sugestoes, [{ name: 'A' }, { name: 'B' }, { name: 'C' }])).toEqual([])
  })
})
