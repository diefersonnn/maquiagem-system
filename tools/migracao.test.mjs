import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { exampleBackup } from './exemplo.mjs'
import {
  brokenLinks, COLLECTIONS, compare, countDocs, decide, decodeValue, LEGACY_PROJECT, migrate, readBackup, readTarget,
  refusal, sameValue, summarize, TENANT_TYPES, TEST_PROJECT,
} from './migracao.mjs'

const NOW = new Date(2026, 11, 15, 12)
const emptyTarget = () => ({ user: null, tenant: null, docs: Object.fromEntries(COLLECTIONS.map(n => [n, new Map()])) })

describe('readBackup', () => {
  it('lê o backup e devolve as datas como Timestamp', () => {
    const { docs } = readBackup(exampleBackup(NOW))
    expect(countDocs(docs)).toBe(22)
    expect(docs.appointments.get('ex-atendimento-6').date).toBeInstanceOf(Timestamp)
  })

  it('recusa outro arquivo, coleção desconhecida e backup incompleto', () => {
    expect(() => readBackup({})).toThrow('não é um backup')
    expect(() => readBackup(null)).toThrow('não é um backup')
    const extra = exampleBackup(NOW)
    extra.collections.novidade = {}
    expect(() => readBackup(extra)).toThrow('novidade')
    const incomplete = exampleBackup(NOW)
    delete incomplete.collections.clients['ex-cliente-1']
    expect(() => readBackup(incomplete)).toThrow('incompleto')
  })

  it('aceita backup de antes dos bloqueios da agenda', () => {
    const old = exampleBackup(NOW)
    delete old.collections.blocks
    delete old.counts.blocks
    expect(readBackup(old).docs.blocks.size).toBe(0)
  })

  it('desfaz os tipos especiais e para no que não sabe copiar', () => {
    const ts = decodeValue({ a: [{ __type: 'timestamp', seconds: 10, nanoseconds: 123456000, iso: 'x' }] }).a[0]
    expect(ts.isEqual(new Timestamp(10, 123456000))).toBe(true)
    expect(decodeValue({ __type: 'number', value: 'NaN' })).toBeNaN()
    expect(() => decodeValue({ __type: 'reference', path: 'clients/1' })).toThrow('reference')
  })
})

describe('exampleBackup', () => {
  it.each(TENANT_TYPES)('serve para o tipo %s, sem vínculo quebrado', type => {
    const { docs } = readBackup(exampleBackup(NOW, type))
    expect(countDocs(docs)).toBe(22)
    expect(brokenLinks(docs)).toEqual([])
    const texts = JSON.stringify([...docs.services.values(), ...docs.inventory.values()])
    expect(/maquia|noiva/i.test(texts)).toBe(type === 'maquiagem')
  })
})

describe('summarize e brokenLinks', () => {
  it('soma o Caixa e conta por status', () => {
    const s = summarize(readBackup(exampleBackup(NOW)).docs)
    expect(s).toMatchObject({ income: 1010.5, expense: 129.9, byStatus: { COMPLETED: 3, SCHEDULED: 2 } })
  })

  it('aponta registros ligados a algo que não existe mais', () => {
    const { docs } = readBackup(exampleBackup(NOW))
    expect(brokenLinks(docs)).toEqual([])
    docs.clients.delete('ex-cliente-4')
    expect(brokenLinks(docs)).toEqual([
      { from: 'appointments', field: 'clientId', to: 'clients', ids: ['ex-atendimento-4'] },
      { from: 'financials', field: 'clientId', to: 'clients', ids: ['ex-atendimento-4-receita'] },
    ])
  })
})

describe('refusal', () => {
  it('nunca grava no banco antigo', () => {
    expect(refusal(LEGACY_PROJECT, LEGACY_PROJECT)).toContain('banco antigo')
    expect(refusal(TEST_PROJECT, LEGACY_PROJECT)).toContain('banco antigo')
  })

  it('não mistura dados reais e fictícios', () => {
    expect(refusal(LEGACY_PROJECT, TEST_PROJECT)).toContain('dados reais')
    expect(refusal('producao-nova', TEST_PROJECT)).toContain('dados reais')
    expect(refusal(TEST_PROJECT, 'producao-nova')).toContain('fictícios')
  })

  it('aceita real para a produção nova, fictício para testes e tudo no emulador', () => {
    expect(refusal(LEGACY_PROJECT, 'producao-nova')).toBeNull()
    expect(refusal(TEST_PROJECT, TEST_PROJECT)).toBeNull()
    expect(refusal(LEGACY_PROJECT, 'demo-blush')).toBeNull()
  })
})

describe('sameValue', () => {
  it('compara valores, listas e datas até os nanossegundos', () => {
    const a = { v: 1, list: [1, { b: null }], at: new Timestamp(5, 1000), nan: NaN }
    expect(sameValue(a, { nan: NaN, at: new Timestamp(5, 1000), list: [1, { b: null }], v: 1 })).toBe(true)
    expect(sameValue(a, { ...a, at: new Timestamp(5, 2000) })).toBe(false)
    expect(sameValue(a, { ...a, extra: 1 })).toBe(false)
    expect(sameValue({ v: undefined }, { w: undefined })).toBe(false)
    expect(sameValue('1', 1)).toBe(false)
    expect(sameValue(null, {})).toBe(false)
  })
})

describe('decide', () => {
  const backup = readBackup(exampleBackup(NOW))

  it('copia para um espaço vazio e continua uma cópia interrompida', () => {
    expect(decide(backup, emptyTarget(), 'u').action).toBe('copy')
    const partial = emptyTarget()
    partial.docs.clients.set('ex-cliente-1', backup.docs.clients.get('ex-cliente-1'))
    const d = decide(backup, partial, 'u')
    expect(d.action).toBe('copy')
    expect(d.diff.missing).toHaveLength(21)
  })

  it('para se o destino tem algo que não veio do backup', () => {
    const extra = emptyTarget()
    extra.docs.clients.set('outra', { firstName: 'x' })
    expect(decide(backup, extra, 'u').action).toBe('blocked')
    const different = emptyTarget()
    different.docs.clients.set('ex-cliente-1', { firstName: 'mudou' })
    expect(decide(backup, different, 'u').action).toBe('blocked')
    expect(decide(backup, { ...emptyTarget(), tenant: { name: 'x' } }, 'u').action).toBe('blocked')
    expect(decide(backup, { ...emptyTarget(), user: { tenantId: 'outro' } }, 'u').action).toBe('blocked')
  })

  it('depois de liberada, a conta não recebe mais nada, mesmo faltando registros', () => {
    expect(decide(backup, { ...emptyTarget(), user: { tenantId: 'u' } }, 'u').action).toBe('done')
  })
})

describe('migrate (no emulador)', () => {
  const app = initializeApp({ projectId: 'demo-migracao' }, 'migracao')
  const db = getFirestore(app)
  const account = { email: 'conta@exemplo.com', name: 'Conta', tenantName: 'Espaço', type: 'maquiagem' }
  const backup = readBackup(exampleBackup(NOW))

  beforeEach(() => fetch('http://127.0.0.1:8085/emulator/v1/projects/demo-migracao/databases/(default)/documents', { method: 'DELETE' }))
  afterAll(() => deleteApp(app))

  it('copia tudo com os mesmos ids e libera a conta no fim', async () => {
    const result = await migrate(db, 'uid1', backup, account)
    expect(result).toMatchObject({ action: 'copied', diff: { same: 22, missing: [], different: [], extra: [] } })
    expect((await db.doc('users/uid1').get()).data()).toEqual({ role: 'admin', tenantId: 'uid1', nome: 'Conta', email: 'conta@exemplo.com' })
    expect((await db.doc('tenants/uid1').get()).data()).toMatchObject({ name: 'Espaço', type: 'maquiagem', createdAt: expect.any(Timestamp) })
    expect((await db.collection('clients').get()).size).toBe(0) // nada na raiz
  })

  it('rodar de novo não grava nada por cima do que a conta já mudou', async () => {
    await migrate(db, 'uid1', backup, account)
    await db.doc('tenants/uid1/clients/ex-cliente-1').update({ firstName: 'Nome novo' })
    await db.doc('tenants/uid1/clients/ex-cliente-2').delete()
    expect((await migrate(db, 'uid1', backup, account)).action).toBe('done')
    const { docs } = await readTarget(db, 'uid1')
    expect(docs.clients.get('ex-cliente-1').firstName).toBe('Nome novo')
    expect(docs.clients.has('ex-cliente-2')).toBe(false)
  })

  it('com dados de outra origem no espaço, não grava nem libera a conta', async () => {
    await db.doc('tenants/uid1/clients/de-outro-lugar').set({ firstName: 'x' })
    expect((await migrate(db, 'uid1', backup, account)).action).toBe('blocked')
    const target = await readTarget(db, 'uid1')
    expect(target.user).toBeNull()
    expect(compare(backup.docs, target.docs).same).toBe(0)
  })

  it('copia mais registros do que cabem numa gravação só', async () => {
    const json = exampleBackup(NOW)
    for (let i = 0; i < 950; i++) json.collections.clients[`muitos-${i}`] = { firstName: `C${i}` }
    json.counts.clients += 950
    // Versões antigas gravavam NaN quando o valor ficava vazio
    json.collections.financials['ex-compra-1-saida'].value = { __type: 'number', value: 'NaN' }
    const result = await migrate(db, 'uid1', readBackup(json), account)
    expect(result).toMatchObject({ action: 'copied', diff: { same: 972 } })
  })
})
