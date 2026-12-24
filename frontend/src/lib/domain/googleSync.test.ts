import { describe, expect, it } from 'vitest'
import { applyResult, batches, CONNECT_MINUTES, DELETED, eventSig, freshConnect, markDeleted, oldEventIds, planSync, REMOVED, SYNC_BATCH, toSyncEvent, type SentMap, type SyncSource } from './googleSync'

const now = new Date('2026-12-23T12:00:00Z')
const apt = (id: string, hoursFromNow: number, extra: Partial<SyncSource> = {}): SyncSource => ({
  id, date: new Date(now.getTime() + hoursFromNow * 3_600_000), duration: 90, status: 'SCHEDULED',
  clientLabel: 'Ana Souza', serviceLabel: 'Noiva', ...extra,
})
const sentOf = (...list: SyncSource[]): SentMap =>
  Object.fromEntries(list.map(a => { const e = toSyncEvent(a, 60); return [a.id, { sig: eventSig(e), start: a.date.getTime() }] }))

describe('planSync', () => {
  it('manda os novos e os que mudaram, e não repete os iguais', () => {
    const a = apt('a', 5), b = apt('b', 30)
    const plan = planSync([a, { ...b, serviceLabel: 'Social' }, apt('c', 50)], sentOf(a, b), now, 60)
    expect(plan.send.map(e => e.id)).toEqual(['b', 'c'])
    expect(plan.remove).toEqual([])
  })
  it('cancelado ou falta sai do Google, mesmo mandado por outro aparelho, uma vez só', () => {
    const a = apt('a', 5), b = apt('b', 6), c = apt('c', 7, { status: 'CANCELLED' })
    const plan = planSync([{ ...a, status: 'CANCELLED' }, { ...b, status: 'NO_SHOW' }, c], sentOf(a, b), now, 60)
    expect(plan.remove).toEqual(['a', 'b', 'c'])
    expect(plan.send).toEqual([])
    const done = applyResult(sentOf(a, b), { eventos: [], apagar: plan.remove }, [], { c: c.date.getTime() })
    expect(done.c).toEqual({ sig: REMOVED, start: c.date.getTime() })
    expect(planSync([{ ...a, status: 'CANCELLED' }, { ...b, status: 'NO_SHOW' }, c], done, now, 60).remove).toEqual([])
  })
  it('depois de "Enviar de novo" (lista zerada), os cancelados saem de novo', () => {
    expect(planSync([apt('a', 5, { status: 'CANCELLED' })], {}, now, 60).remove).toEqual(['a'])
  })
  it('reativado depois de sair do Google volta', () => {
    const a = apt('a', 5)
    const sent: SentMap = { a: { sig: REMOVED, start: a.date.getTime() } }
    expect(planSync([a], sent, now, 60).send.map(e => e.id)).toEqual(['a'])
  })
  it('apagado da agenda sai enquanto está na janela; o que passou só é esquecido', () => {
    const futuro = apt('f', 10), ontem = apt('o', -20), antigo = apt('v', -60)
    const plan = planSync([], sentOf(futuro, ontem, antigo), now, 60)
    expect(plan.remove).toEqual(['f', 'o'])
    expect(plan.forget).toEqual(['v'])
  })
  it('apagado neste aparelho sai do Google mesmo sem ter sido mandado daqui, e não repete', () => {
    const a = apt('a', 10)
    const sent = markDeleted({}, 'a', a.date)
    expect(sent.a.sig).toBe(DELETED)
    const plan = planSync([], sent, now, 60)
    expect(plan.remove).toEqual(['a'])
    const done = applyResult(sent, { eventos: [], apagar: ['a'] }, [])
    expect(planSync([], done, now, 60)).toEqual({ send: [], remove: [], forget: [] })
  })
  it('feito continua no Google', () => {
    const a = apt('a', -2)
    expect(planSync([{ ...a, status: 'COMPLETED' }], sentOf(a), now, 60)).toEqual({ send: [], remove: [], forget: [] })
  })
  it('sem duração usa o intervalo, e nunca menos de 5 minutos', () => {
    expect(toSyncEvent(apt('a', 1, { duration: null }), 45).minutos).toBe(45)
    expect(toSyncEvent(apt('a', 1, { duration: null }), 0).minutos).toBe(60)
    expect(toSyncEvent(apt('a', 1, { duration: 2 }), 60).minutos).toBe(5)
  })
})

describe('batches e applyResult', () => {
  it('divide em pedidos de até 20, apagando primeiro', () => {
    const send = Array.from({ length: 25 }, (_, i) => toSyncEvent(apt(`s${i}`, i + 1), 60))
    const out = batches({ send, remove: ['x', 'y'] })
    expect(out).toHaveLength(2)
    expect(out[0].apagar).toEqual(['x', 'y'])
    expect(out[0].eventos).toHaveLength(SYNC_BATCH - 2)
    expect(out[1].eventos).toHaveLength(7)
  })
  it('lembra o que deu certo e esquece o que falhou, para tentar de novo', () => {
    const a = toSyncEvent(apt('a', 1), 60), b = toSyncEvent(apt('b', 2), 60)
    const next = applyResult({ x: { sig: '', start: 0 }, y: { sig: '', start: 0 } }, { eventos: [a, b], apagar: ['x', 'y'] }, ['b', 'y'])
    expect(Object.keys(next).sort()).toEqual(['a', 'x', 'y'])
    expect(next.x.sig).toBe(REMOVED)
    expect(next.y).toEqual({ sig: '', start: 0 })
  })
})

describe('freshConnect', () => {
  const saved = { ligacao: 'abc', url: 'https://accounts.google.com/x', desde: 1_000_000 }
  it('devolve a conexão enquanto o servidor ainda guarda a autorização', () => {
    expect(freshConnect(JSON.stringify(saved), 1_000_000 + 60_000)).toEqual(saved)
  })
  it('vencida, do futuro, incompleta ou ilegível: nada', () => {
    expect(freshConnect(JSON.stringify(saved), 1_000_000 + CONNECT_MINUTES * 60_000)).toBeNull()
    expect(freshConnect(JSON.stringify(saved), 999_000)).toBeNull()
    expect(freshConnect(JSON.stringify({ ligacao: 'abc' }), 1_000_000)).toBeNull()
    expect(freshConnect('{', 1_000_000)).toBeNull()
    expect(freshConnect(null, 1_000_000)).toBeNull()
  })
})

describe('oldEventIds', () => {
  it('só os de antes de ontem, que a sincronização não manda de novo', () => {
    const at = new Date(2026, 11, 24, 15)
    const list = [
      { id: 'semana', date: new Date(2026, 11, 17, 10) },
      { id: 'anteontem', date: new Date(2026, 11, 22, 23, 59) },
      { id: 'ontem', date: new Date(2026, 11, 23, 0, 0) },
      { id: 'amanha', date: new Date(2026, 11, 25, 10) },
    ]
    expect(oldEventIds(list, at)).toEqual(['semana', 'anteontem'])
  })
})
