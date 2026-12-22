import { describe, expect, it } from 'vitest'
import { addNote, cleanNotes, cleanNoteText, NOTES_MAX, removeNote, type ClientNote } from './notes'

const day = (d: number) => new Date(2026, 11, d, 10)
const asDate = (v: unknown) => (v instanceof Date ? v : null)

describe('anotações', () => {
  it('limpa o texto', () => {
    expect(cleanNoteText('  trocou a base \n\n\n\nfoi bem ')).toBe('trocou a base \n\nfoi bem')
    expect(cleanNoteText('   ')).toBeNull()
    expect(cleanNoteText('x'.repeat(600))).toHaveLength(500)
  })

  it('a nova vai para o topo e o limite corta as antigas', () => {
    let list: ClientNote[] = []
    list = addNote(list, 'primeira', day(1), 'a')
    list = addNote(list, 'segunda', day(2), 'b')
    list = addNote(list, '  ', day(3), 'c')
    expect(list.map(n => n.text)).toEqual(['segunda', 'primeira'])
    const many = Array.from({ length: NOTES_MAX }, (_, i) => ({ id: `n${i}`, at: day(1), text: 'x' }))
    const next = addNote(many, 'nova', day(5), 'z')
    expect(next).toHaveLength(NOTES_MAX)
    expect(next[0].id).toBe('z')
  })

  it('tira uma', () => {
    const list = addNote(addNote([], 'a', day(1), 'a'), 'b', day(2), 'b')
    expect(removeNote(list, 'a').map(n => n.id)).toEqual(['b'])
  })

  it('lê do banco ignorando o que estiver estragado', () => {
    const raw = [{ id: 'a', at: day(1), text: 'ok' }, { id: 'b', at: 'ontem', text: 'x' }, { at: day(2), text: 'sem id' }, null, { id: 'c', at: day(3), text: ' ' }]
    expect(cleanNotes(raw, asDate)).toEqual([{ id: 'a', at: day(1), text: 'ok' }])
    expect(cleanNotes('lista', asDate)).toEqual([])
  })
})
