import { describe, expect, it } from 'vitest'
import { packageProgress, progressLabel, usablePackages, validSessions } from './packages'

const now = new Date(2026, 11, 24, 10)
const pkg = (id: string, total: number, extra: Partial<{ expiresAt: Date | null; serviceId: string }> = {}) =>
  ({ id, total, expiresAt: null, serviceId: 'drenagem', ...extra })
const apt = (id: string, packageId: string | null, status: string) => ({ id, packageId, status })

describe('pacotes de sessões', () => {
  const apts = [
    apt('1', 'p', 'COMPLETED'), apt('2', 'p', 'COMPLETED'), apt('3', 'p', 'COMPLETED'),
    apt('4', 'p', 'SCHEDULED'), apt('5', 'p', 'CANCELLED'), apt('6', 'p', 'NO_SHOW'), apt('7', null, 'COMPLETED'),
  ]

  it('conta feitas e marcadas; cancelada e falta não gastam sessão', () => {
    const p = packageProgress(pkg('p', 10), apts, now)
    expect(p).toMatchObject({ done: 3, booked: 1, free: 6, left: 7, finished: false, ending: false })
    expect(progressLabel(10, p)).toBe('3 de 10 feitas · 1 marcada')
  })

  it('avisa quando faltam 2 e quando acabou', () => {
    expect(packageProgress(pkg('p', 5), apts, now).ending).toBe(true)
    expect(packageProgress(pkg('p', 3), apts, now)).toMatchObject({ finished: true, left: 0, ending: false })
  })

  it('o atendimento em edição não conta como marcado', () => {
    expect(packageProgress(pkg('p', 4), apts, now, '4').free).toBe(1)
    expect(packageProgress(pkg('p', 4), apts, now).free).toBe(0)
  })

  it('só oferece pacote do mesmo serviço, com sessão livre e na validade', () => {
    const list = [
      pkg('cheio', 4),
      pkg('outro', 10, { serviceId: 'limpeza' }),
      pkg('vencido', 10, { expiresAt: new Date(2026, 11, 1) }),
      pkg('sem-prazo', 10),
      pkg('vence-antes', 10, { expiresAt: new Date(2027, 0, 30) }),
    ]
    expect(usablePackages(list, 'drenagem', [], now).map(p => p.id)).toEqual(['vence-antes', 'cheio', 'sem-prazo'])
    expect(usablePackages(list, 'drenagem', apts.map(a => ({ ...a, packageId: a.packageId && 'cheio' })), now).map(p => p.id))
      .toEqual(['vence-antes', 'sem-prazo'])
  })

  it('número de sessões de 1 a 100', () => {
    expect([validSessions(10), validSessions(0), validSessions(2.5), validSessions(101)]).toEqual([true, false, false, false])
  })
})
