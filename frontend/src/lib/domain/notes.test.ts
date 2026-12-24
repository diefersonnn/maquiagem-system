import { describe, expect, it } from 'vitest'
import { addNote, cleanNotes, cleanNoteText, NOTES_MAX, planAddNote, type ClientNote } from './notes'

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

  it('ao anotar, grava só a nova e as que passaram de 100', () => {
    const list = addNote([], 'a', day(1), 'a')
    expect(planAddNote(list, 'b', day(2), 'b')).toEqual({ added: { id: 'b', at: day(2), text: 'b' }, dropped: [] })
    expect(planAddNote(list, '   ', day(2), 'b')).toEqual({ added: null, dropped: [] })
    const full: ClientNote[] = Array.from({ length: NOTES_MAX }, (_, i) => ({ id: `n${i}`, at: new Date(2026, 0, 1, 0, i), text: 'x' }))
    const plan = planAddNote(full, 'nova', day(20), 'nova')
    expect(plan.added?.id).toBe('nova')
    expect(plan.dropped.map(n => n.id)).toEqual(['n0'])
  })

  it('lê do banco ignorando o que estiver estragado', () => {
    const raw = [{ id: 'a', at: day(1), text: 'ok' }, { id: 'b', at: 'ontem', text: 'x' }, { at: day(2), text: 'sem id' }, null, { id: 'c', at: day(3), text: ' ' }]
    expect(cleanNotes(raw, asDate)).toEqual([{ id: 'a', at: day(1), text: 'ok' }])
    expect(cleanNotes('lista', asDate)).toEqual([])
  })
})
