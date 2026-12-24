/**
 * Anotações com data no cadastro da cliente ("trocou a base", "pediu desconto no pacote"). Funções puras.
 * Ficam numa lista dentro do próprio cadastro, da mais nova para a mais antiga, até 100.
 */

export interface ClientNote {
  id: string
  at: Date
  text: string
}

export const NOTE_MAX_LENGTH = 500
export const NOTES_MAX = 100

/** Texto da anotação limpo, ou null se ficou vazio. */
export function cleanNoteText(value: string): string | null {
  const text = value.trim().replace(/\n{3,}/g, '\n\n').slice(0, NOTE_MAX_LENGTH).trim()
  return text || null
}

/** Põe uma anotação no topo; passando de 100, as mais antigas saem. */
export function addNote(list: ClientNote[], text: string, at: Date, id: string): ClientNote[] {
  const clean = cleanNoteText(text)
  if (!clean) return list
  return [{ id, at, text: clean }, ...list].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, NOTES_MAX)
}

/**
 * O que gravar ao anotar: a anotação nova e as mais antigas que saem por passar de 100.
 * Cada uma entra e sai sozinha no banco, para não apagar o que outro aparelho anotou.
 */
export function planAddNote(list: ClientNote[], text: string, at: Date, id: string): { added: ClientNote | null; dropped: ClientNote[] } {
  const next = addNote(list, text, at, id)
  const kept = new Set(next.map(n => n.id))
  return {
    added: next.find(n => n.id === id) ?? null,
    dropped: list.filter(n => !kept.has(n.id)),
  }
}

/** Lê a lista do banco (datas já convertidas): descarta o que estiver estragado e ordena. */
export function cleanNotes(value: unknown, toDate: (v: unknown) => Date | null): ClientNote[] {
  if (!Array.isArray(value)) return []
  const out: ClientNote[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    const at = toDate(r.at)
    const text = typeof r.text === 'string' ? cleanNoteText(r.text) : null
    if (typeof r.id === 'string' && r.id && at && text) out.push({ id: r.id, at, text })
  }
  return out.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, NOTES_MAX)
}
