/**
 * Etiquetas das clientes ("noiva 2027", "indicação", "pacote"). Funções puras.
 * Servem para filtrar a lista e mandar a mesma mensagem para um grupo, uma pessoa por vez.
 */
import type { Client } from '@/types'
import { normalizeText } from './text'

export const TAG_MAX_LENGTH = 24
export const TAGS_PER_CLIENT = 10

/** Etiqueta limpa: sem espaços sobrando, no máximo 24 letras. Vazia → null. */
export function cleanTag(value: string): string | null {
  const tag = value.trim().replace(/\s+/g, ' ').slice(0, TAG_MAX_LENGTH).trim()
  return tag || null
}

/** Mesma etiqueta, sem ligar para maiúsculas e acentos. */
export function sameTag(a: string, b: string): boolean {
  return normalizeText(a) === normalizeText(b)
}

/** Lista limpa, sem repetidas, no máximo 10. Aceita o que vier do banco. */
export function cleanTags(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const out: string[] = []
  for (const v of value) {
    const tag = typeof v === 'string' ? cleanTag(v) : null
    if (tag && !out.some(t => sameTag(t, tag))) out.push(tag)
    if (out.length === TAGS_PER_CLIENT) break
  }
  return out
}

/** Põe ou tira uma etiqueta. */
export function toggleTag(tags: string[], tag: string): string[] {
  return tags.some(t => sameTag(t, tag)) ? tags.filter(t => !sameTag(t, tag)) : cleanTags([...tags, tag])
}

export function hasTag(client: Client, tag: string): boolean {
  return (client.tags ?? []).some(t => sameTag(t, tag))
}

/** Todas as etiquetas em uso, com quantas pessoas têm cada uma; as mais usadas primeiro. */
export function tagCounts(clients: Client[]): { tag: string; count: number }[] {
  const map = new Map<string, { tag: string; count: number }>()
  for (const c of clients) {
    for (const tag of c.tags ?? []) {
      const key = normalizeText(tag)
      const entry = map.get(key)
      if (entry) entry.count++
      else map.set(key, { tag, count: 1 })
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'pt-BR'))
}
