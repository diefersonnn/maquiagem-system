import { describe, expect, it } from 'vitest'
import { cleanCounts, cleanSubscription, dayCounts, reminderNotice, requestNotice, tomorrowInBrazil } from './notices'
import { timeParts } from './publicTimes'

const key = (bytes: number) => Buffer.alloc(bytes, 7).toString('base64url')
const sub = (endpoint: string) => ({ endpoint, keys: { p256dh: key(65), auth: key(16) } })

describe('cleanSubscription', () => {
  it('aceita os serviços de aviso dos navegadores', () => {
    for (const endpoint of [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://web.push.apple.com/QGd',
      'https://updates.push.services.mozilla.com/wpush/v2/x',
      'https://wns2-par02p.notify.windows.com/w/?token=x',
    ]) expect(cleanSubscription(sub(endpoint)).endpoint).toBe(endpoint)
  })
  it('recusa outro endereço ou chave errada', () => {
    for (const endpoint of ['https://exemplo.com/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://x@fcm.googleapis.com/x', 'nada']) {
      expect(() => cleanSubscription(sub(endpoint))).toThrow()
    }
    expect(() => cleanSubscription({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: key(64), auth: key(16) } })).toThrow()
    expect(() => cleanSubscription(null)).toThrow()
  })
})

describe('dayCounts', () => {
  const now = new Date(2026, 11, 24, 20, 0)
  it('conta só as que não confirmaram, de amanhã até 7 dias', () => {
    const apts = [
      { date: new Date(2026, 11, 24, 21, 0), status: 'SCHEDULED' as const },
      { date: new Date(2026, 11, 25, 9, 0), status: 'SCHEDULED' as const },
      { date: new Date(2026, 11, 25, 10, 0), status: 'SCHEDULED' as const },
      { date: new Date(2026, 11, 25, 11, 0), status: 'CONFIRMED' as const },
      { date: new Date(2026, 11, 31, 23, 0), status: 'SCHEDULED' as const },
      { date: new Date(2027, 0, 1, 9, 0), status: 'SCHEDULED' as const },
    ]
    expect(dayCounts(apts, now)).toEqual({ '2026-12-25': 2, '2026-12-31': 1 })
  })
})

describe('cleanCounts', () => {
  it('aceita só dia e número, e tira os zeros', () => {
    expect(cleanCounts({ '2026-12-25': 2, '2026-12-26': 0 })).toEqual({ '2026-12-25': 2 })
    for (const bad of [null, [], { amanha: 1 }, { '2026-12-25': 'Maria' }, { '2026-12-25': 1.5 }, { '2026-12-25': 500 }]) {
      expect(() => cleanCounts(bad)).toThrow()
    }
  })
})

describe('textos', () => {
  it('amanhã no horário de Brasília', () => {
    expect(tomorrowInBrazil(Date.parse('2026-12-24T12:00:00Z'))).toBe('2026-12-25')
    expect(tomorrowInBrazil(Date.parse('2026-12-31T02:00:00Z'))).toBe('2026-12-31') // 23h do dia 30
  })
  it('lembrete no singular e no plural', () => {
    expect(reminderNotice(1).body).toMatch(/^Amanhã você tem 1 cliente que ainda não confirmou\./)
    expect(reminderNotice(4).body).toMatch(/^Amanhã você tem 4 clientes que ainda não confirmaram\./)
  })
  it('pedido mostra só o primeiro nome', () => {
    const n = requestNotice({ name: '  Maria  da Silva ', serviceName: 'Noiva' }, timeParts('2026-12-26T14:30-03:00'), 2)
    expect(n.title).toBe('Pedidos de horário (2)')
    expect(n.body).toBe('Maria pediu sáb, 26/12, às 14:30 · Noiva. Toque para responder.')
    expect(n.badge).toBe(2)
  })
})
