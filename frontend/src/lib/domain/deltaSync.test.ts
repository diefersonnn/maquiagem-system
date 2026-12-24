import { describe, expect, it } from 'vitest'
import { decodeDeleted, deltaCutoff, FULL_SYNC_DAYS, needsFullSync, OVERLAP_MS, parseSyncMeta } from './deltaSync'

const DAY = 86_400_000

describe('leitura só do que mudou', () => {
  it('lê o que foi guardado no aparelho', () => {
    expect(parseSyncMeta(null)).toBeNull()
    expect(parseSyncMeta('{quebrado')).toBeNull()
    expect(parseSyncMeta('{"full":1}')).toBeNull()
    expect(parseSyncMeta('{"full":5,"count":300}')).toEqual({ full: 5, count: 300 })
  })

  it('lê tudo na primeira vez, depois de uma semana, com o relógio voltando ou com o guardado incompleto', () => {
    const now = 100 * DAY
    const meta = { full: now - DAY, count: 300 }
    expect(needsFullSync(null, 300, now)).toBe(true)
    expect(needsFullSync(meta, 0, now)).toBe(true)
    expect(needsFullSync(meta, 300, now)).toBe(false)
    expect(needsFullSync(meta, 271, now)).toBe(false)
    expect(needsFullSync(meta, 269, now)).toBe(true)
    expect(needsFullSync({ full: now - (FULL_SYNC_DAYS + 1) * DAY, count: 300 }, 300, now)).toBe(true)
    expect(needsFullSync({ full: now + DAY, count: 300 }, 300, now)).toBe(true)
  })

  it('corta na gravação mais nova, com folga', () => {
    expect(deltaCutoff([])).toBeNull()
    expect(deltaCutoff([null, null])).toBeNull()
    expect(deltaCutoff([5 * DAY, null, 7 * DAY, 6 * DAY])).toBe(7 * DAY - OVERLAP_MS)
    expect(OVERLAP_MS).toBe(0)
  })

  it('anota os excluídos', () => {
    expect([...decodeDeleted({ v: { a: 1, b: 2 } })]).toEqual(['a', 'b'])
    expect(decodeDeleted(null).size).toBe(0)
    expect(decodeDeleted({ v: 'x' }).size).toBe(0)
  })
})
