import { describe, expect, it } from 'vitest'
import { allowReport, buildReport, MAX_REPORTS_PER_DAY } from './errorReport'

describe('buildReport', () => {
  it('leva o tipo, a tela, a versão e o ponto do código, nunca a mensagem', () => {
    const err = new TypeError('Cannot read Ana Souza')
    err.stack = 'TypeError: Cannot read Ana Souza\n    at x (https://app.exemplo.com.br/_next/static/chunks/0j3u4.js:1:2345)\n    at y (https://app.exemplo.com.br/_next/static/chunks/b.js:2:3)'
    const report = buildReport(err, '/schedule', 'abc123')
    expect(report).toEqual({ tipo: 'TypeError', tela: '/schedule', versao: 'abc123', onde: '/_next/static/chunks/0j3u4.js:1:2345' })
    expect(JSON.stringify(report)).not.toContain('Ana')
  })
  it('o que não é Error vira só "Erro", e a tela perde o resto do endereço', () => {
    expect(buildReport('texto qualquer', '/cliente?id=abc', '')).toEqual({ tipo: 'Erro', tela: '/cliente', versao: '' })
  })
  it('nome de erro estranho não passa', () => {
    const err = new Error('x')
    err.name = 'Erro de Ana'
    expect(buildReport(err, '/', 'abc').tipo).toBe('Erro')
  })
})

describe('allowReport', () => {
  const now = Date.UTC(2026, 11, 22, 12)
  it(`deixa ${MAX_REPORTS_PER_DAY} por dia`, () => {
    let sent: number[] = []
    for (let i = 0; i < MAX_REPORTS_PER_DAY; i++) sent = allowReport(sent, now + i)!
    expect(allowReport(sent, now + 10)).toBeNull()
    expect(allowReport(sent, now + 24 * 3600_000 + 10)).toEqual([now + 24 * 3600_000 + 10])
  })
  it('ignora datas estranhas guardadas no aparelho', () => {
    expect(allowReport([NaN, now + 999_999], now)).toEqual([now])
  })
})
