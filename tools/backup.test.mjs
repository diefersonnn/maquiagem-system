// Backup: o formato do app volta igual pela migração, e o backup do banco inteiro restaura um espaço.
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { GeoPoint as AdminGeoPoint, getFirestore, Timestamp as AdminTimestamp } from 'firebase-admin/firestore'
import { Bytes, GeoPoint, Timestamp } from 'firebase/firestore'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { serializeValue } from '../frontend/src/lib/domain/backupFormat.ts'
import { estimateReads, readAll, serializeAdmin } from './backup-geral.mjs'
import { exampleBackup } from './exemplo.mjs'
import { COLLECTIONS, compare, decideRestore, decodeValue, migrate, readBackup, readTarget, restore, sameValue } from './migracao.mjs'

const NOW = new Date(2026, 11, 15, 12)
const viaJson = value => decodeValue(JSON.parse(JSON.stringify(value)))

describe('formato do arquivo', () => {
  it('o que o app grava, a migração lê de volta com os mesmos tipos', () => {
    const fromApp = {
      date: new Timestamp(1_765_800_000, 123_456_000), place: new GeoPoint(-23.5, -46.6), photo: Bytes.fromUint8Array(new Uint8Array([1, 2, 255])),
      value: 180.5, empty: NaN, list: [1, 'a', { at: new Timestamp(10, 0) }], nothing: null, text: 'Noiva', active: true,
    }
    const expected = {
      date: new AdminTimestamp(1_765_800_000, 123_456_000), place: new AdminGeoPoint(-23.5, -46.6), photo: Buffer.from([1, 2, 255]),
      value: 180.5, empty: NaN, list: [1, 'a', { at: new AdminTimestamp(10, 0) }], nothing: null, text: 'Noiva', active: true,
    }
    expect(sameValue(viaJson(serializeValue(fromApp)), expected)).toBe(true)
    // O backup do banco inteiro grava igual ao app
    expect(JSON.stringify(serializeAdmin(expected))).toBe(JSON.stringify(serializeValue(fromApp)))
  })
})

describe('backup do banco inteiro e restauração (no emulador)', () => {
  const app = initializeApp({ projectId: 'demo-backup' }, 'backup')
  const db = getFirestore(app)
  const account = { email: 'conta@exemplo.com', name: 'Conta', tenantName: 'Espaço', type: 'maquiagem' }

  beforeEach(() => fetch('http://127.0.0.1:8085/emulator/v1/projects/demo-backup/databases/(default)/documents', { method: 'DELETE' }))
  afterAll(() => deleteApp(app))

  it('lê contas, pedidos e cada espaço num arquivo que a migração aceita', async () => {
    await migrate(db, 'uid1', readBackup(exampleBackup(NOW)), account)
    await db.doc('signupRequests/uid2').set({ nome: 'Pedido', status: 'pendente', createdAt: AdminTimestamp.fromDate(NOW) })
    await db.doc('tenants/uid1/supportLog/l1').set({ uid: 'suporte', nome: 'Suporte', at: AdminTimestamp.fromDate(NOW) })

    // 22 do espaço, mais conta, espaço, pedido e entrada do suporte; mais 1 leitura por contagem (13 coleções)
    expect(await estimateReads(db)).toEqual({ docs: 26, reads: 26 + 13 })
    const { accounts, spaces } = await readAll(db, 'demo-backup', NOW)
    expect(Object.keys(accounts.users)).toEqual(['uid1'])
    expect(accounts.signupRequests.uid2.createdAt).toMatchObject({ __type: 'timestamp' })
    expect(Object.keys(accounts.supportLog.uid1)).toEqual(['l1'])
    expect(spaces).toHaveLength(1)
    const backup = readBackup(JSON.parse(JSON.stringify(spaces[0])))
    expect(backup.tenantId).toBe('uid1')
    expect(compare(backup.docs, (await readTarget(db, 'uid1')).docs)).toMatchObject({ same: 22, missing: [], different: [], extra: [] })
  })

  it('restaura só o que foi apagado, sem desfazer o que mudou nem o que é novo', async () => {
    await migrate(db, 'uid1', readBackup(exampleBackup(NOW)), account)
    const backup = readBackup(JSON.parse(JSON.stringify((await readAll(db, 'demo-backup', NOW)).spaces[0])))
    await db.doc('tenants/uid1/clients/ex-cliente-1').delete()
    await db.doc('tenants/uid1/appointments/ex-atendimento-1').delete()
    await db.doc('tenants/uid1/clients/ex-cliente-2').update({ firstName: 'Mudou depois' })
    await db.doc('tenants/uid1/clients/nova').set({ firstName: 'Nova' })

    expect(await restore(db, 'uid1', backup)).toMatchObject({ action: 'restored', created: 2 })
    const { docs } = await readTarget(db, 'uid1')
    expect(docs.clients.has('ex-cliente-1')).toBe(true)
    expect(docs.appointments.has('ex-atendimento-1')).toBe(true)
    expect(docs.clients.get('ex-cliente-2').firstName).toBe('Mudou depois')
    expect(docs.clients.has('nova')).toBe(true)
    // De novo: não falta nada
    expect((await restore(db, 'uid1', backup)).action).toBe('nothing')
  })

  it('não restaura em conta sem espaço nem com backup de outro espaço', async () => {
    const backup = readBackup(exampleBackup(NOW))
    expect((await restore(db, 'uid1', backup)).action).toBe('blocked')
    await migrate(db, 'uid1', backup, account)
    const empty = Object.fromEntries(COLLECTIONS.map(n => [n, new Map()]))
    const target = { user: { tenantId: 'uid1' }, tenant: { name: 'x' }, docs: empty }
    expect(decideRestore({ ...backup, tenantId: 'outro' }, target, 'uid1')).toMatchObject({ action: 'blocked', reason: expect.stringContaining('outro') })
  })
})
