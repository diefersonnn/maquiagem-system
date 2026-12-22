import { describe, expect, it } from 'vitest'
import type { Client } from '@/types'
import { cleanTag, cleanTags, hasTag, tagCounts, toggleTag } from './tags'

const client = (id: string, tags?: string[]) => ({ id, firstName: id, lastName: '', phone: '', tags, createdAt: null, updatedAt: null }) as Client

describe('etiquetas', () => {
  it('limpa espaços e corta no tamanho', () => {
    expect(cleanTag('  noiva   2027 ')).toBe('noiva 2027')
    expect(cleanTag('   ')).toBeNull()
    expect(cleanTag('x'.repeat(40))).toHaveLength(24)
  })

  it('tira repetidas (maiúsculas e acentos não contam), lixo e excesso', () => {
    expect(cleanTags(['Indicação', 'indicacao', ' ', 3, 'Pacote'])).toEqual(['Indicação', 'Pacote'])
    expect(cleanTags('noiva')).toEqual([])
    expect(cleanTags(Array.from({ length: 15 }, (_, i) => `t${i}`))).toHaveLength(10)
  })

  it('põe e tira', () => {
    expect(toggleTag(['Noiva'], 'pacote')).toEqual(['Noiva', 'pacote'])
    expect(toggleTag(['Noiva', 'pacote'], 'NOIVA')).toEqual(['pacote'])
  })

  it('filtra e conta', () => {
    const list = [client('a', ['Noiva', 'Pacote']), client('b', ['noiva']), client('c')]
    expect(hasTag(list[1], 'Noiva')).toBe(true)
    expect(hasTag(list[2], 'Noiva')).toBe(false)
    expect(tagCounts(list)).toEqual([{ tag: 'Noiva', count: 2 }, { tag: 'Pacote', count: 1 }])
  })
})
