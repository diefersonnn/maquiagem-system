import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import {
  collection, deleteDoc, deleteField, doc, getDoc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp, setDoc,
  Timestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore'
import * as lite from 'firebase/firestore/lite'
import { initializeApp } from 'firebase/app'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { TENANT_COLLECTIONS, TENANT_NAME_MAX, TENANT_TYPES as APP_TYPES } from '../frontend/src/lib/domain/tenant.ts'
import { SIGNUP_NAME_MAX } from '../frontend/src/lib/domain/signup.ts'
import { accessState, GRACE_DAYS, MIN_PRICE, readOnlyFrom, TRIAL_DAYS, trialEnd } from '../frontend/src/lib/domain/subscription.ts'
import { SUPPORT_HOURS } from '../frontend/src/lib/domain/support.ts'
import { TERMS_VERSION } from '../frontend/src/lib/domain/terms.ts'
import { exampleBackup } from './exemplo.mjs'
import { COLLECTIONS, readBackup, TENANT_TYPES } from './migracao.mjs'

const rulesFile = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')
const startEnv = (projectId, rules) =>
  initializeTestEnvironment({ projectId, firestore: { rules, host: '127.0.0.1', port: 8085 } })

it('a lista de coleções é a mesma no app, na migração e nas regras', () => {
  expect(COLLECTIONS).toEqual([...TENANT_COLLECTIONS])
  const inRules = rulesFile('firestore.rules').match(/colecao in \[([^\]]+)\]/)[1].match(/\w+/g)
  expect(inRules).toEqual([...TENANT_COLLECTIONS])
})

it('os tipos e os limites de texto são os mesmos no app, na migração e nas regras', () => {
  const rules = rulesFile('firestore.rules')
  expect(TENANT_TYPES).toEqual([...APP_TYPES])
  expect(rules.match(/data\.type in \[([^\]]+)\]/)[1].match(/\w+/g)).toEqual([...APP_TYPES])
  const limits = field => [...rules.matchAll(new RegExp(`textoValido\\(request\\.resource\\.data\\.${field}, (\\d+)\\)`, 'g'))].map(m => Number(m[1]))
  expect(limits('name')).toEqual([TENANT_NAME_MAX, TENANT_NAME_MAX])
  expect(limits('negocio')).toEqual([TENANT_NAME_MAX])
  expect(limits('nome')).toEqual([SIGNUP_NAME_MAX])
})

it('a validade do acesso do suporte é a mesma no app e nas regras', () => {
  expect(rulesFile('firestore.rules')).toContain(`duration.value(${SUPPORT_HOURS}, 'h')`)
})

it('a tolerância da assinatura é a mesma no app e nas regras', () => {
  expect(rulesFile('firestore.rules')).toContain(`duration.value(${GRACE_DAYS}, 'd')`)
})

it('o preço mínimo é o mesmo no app e nas regras', () => {
  expect(rulesFile('firestore.rules')).toContain(`data.precoMensal >= ${MIN_PRICE})`)
})

describe('firestore.rules', () => {
  let env
  // A conta de suporte entra com o app autenticador, como exigem as regras. Sem ele: semCodigo()
  const TOTP = { firebase: { sign_in_provider: 'password', sign_in_second_factor: 'totp' } }
  const as = uid => env.authenticatedContext(uid, uid.startsWith('suporte') ? TOTP : undefined).firestore()
  const semCodigo = uid => env.authenticatedContext(uid).firestore()

  beforeAll(async () => { env = await startEnv('demo-regras', rulesFile('firestore.rules')) })
  afterAll(() => env.cleanup())
  beforeEach(async () => {
    await env.clearFirestore()
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore()
      await setDoc(doc(db, 'users/ana'), { role: 'admin', tenantId: 'esp-ana' })
      await setDoc(doc(db, 'users/bia'), { role: 'admin', tenantId: 'esp-bia' })
      await setDoc(doc(db, 'users/suporte'), { role: 'suporte', nome: 'Suporte' })
      await setDoc(doc(db, 'users/papel-errado'), { role: 'outro', tenantId: 'esp-ana' })
      await setDoc(doc(db, 'tenants/esp-ana'), { name: 'Ana', type: 'maquiagem' })
      await setDoc(doc(db, 'tenants/esp-bia'), { name: 'Bia', type: 'estetica' })
      for (const name of TENANT_COLLECTIONS) {
        await setDoc(doc(db, `tenants/esp-ana/${name}/1`), { value: 1 })
        await setDoc(doc(db, `tenants/esp-bia/${name}/1`), { value: 1 })
        await setDoc(doc(db, `${name}/antigo`), { value: 1 })
      }
    })
  })

  it.each(TENANT_COLLECTIONS)('a dona lê, cria, altera e apaga em %s', async name => {
    const db = as('ana')
    await assertSucceeds(getDocs(collection(db, `tenants/esp-ana/${name}`)))
    await assertSucceeds(setDoc(doc(db, `tenants/esp-ana/${name}/2`), { value: 2 }))
    await assertSucceeds(updateDoc(doc(db, `tenants/esp-ana/${name}/2`), { value: 3 }))
    await assertSucceeds(deleteDoc(doc(db, `tenants/esp-ana/${name}/2`)))
  })

  it('as consultas do app passam', async () => {
    const apts = collection(as('ana'), 'tenants/esp-ana/appointments')
    const day = Timestamp.now()
    await assertSucceeds(getDocs(query(apts, where('date', '>=', day), where('date', '<=', day), orderBy('date'))))
    await assertSucceeds(getDocs(query(apts, where('status', 'in', ['SCHEDULED', 'CONFIRMED']))))
    await assertSucceeds(getDocs(query(apts, where('clientId', '==', 'x'))))
  })

  // O suporte sem registrar a entrada vê o nome do espaço, e nenhum dado
  it.each(['bia', 'suporte', 'papel-errado', 'sem-cadastro'])('%s não acessa os dados do espaço da ana', async uid => {
    const db = as(uid)
    if (uid !== 'suporte') await assertFails(getDoc(doc(db, 'tenants/esp-ana')))
    await assertFails(getDocs(collection(db, 'tenants/esp-ana/supportLog')))
    for (const name of TENANT_COLLECTIONS) {
      await assertFails(getDocs(collection(db, `tenants/esp-ana/${name}`)))
      await assertFails(getDoc(doc(db, `tenants/esp-ana/${name}/1`)))
      await assertFails(setDoc(doc(db, `tenants/esp-ana/${name}/novo`), { value: 1 }))
      await assertFails(updateDoc(doc(db, `tenants/esp-ana/${name}/1`), { value: 2 }))
      await assertFails(deleteDoc(doc(db, `tenants/esp-ana/${name}/1`)))
    }
  })

  it('os registros do espaço de exemplo passam pela conferência dos campos', async () => {
    // O Admin SDK devolve Timestamp do Admin: troca pelo do app antes de gravar
    const toApp = v => v?.constructor?.name === 'Timestamp' ? new Timestamp(v.seconds, v.nanoseconds)
      : Array.isArray(v) ? v.map(toApp) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toApp(x)])) : v
    const { docs } = readBackup(exampleBackup(new Date(2026, 11, 15, 12)))
    const db = as('ana')
    const batch = writeBatch(db)
    for (const name of COLLECTIONS) for (const [id, data] of docs[name]) batch.set(doc(db, `tenants/esp-ana/${name}/${id}`), toApp(data))
    await assertSucceeds(batch.commit())
  })

  it('recusa campo principal com tipo errado ou texto enorme, e apagar continua livre', async () => {
    const db = as('ana')
    const at = path => doc(db, `tenants/esp-ana/${path}`)
    const now = Timestamp.fromDate(new Date(2026, 11, 15, 10))
    const apt = { clientId: 'c1', serviceId: 's1', date: now, status: 'SCHEDULED', value: 180, deposit: 0, notes: null, clientName: 'Ana', serviceName: 'Noiva', packageId: null }
    await assertSucceeds(setDoc(at('appointments/a1'), apt))
    for (const wrong of [{ date: '2026-12-15' }, { value: '180' }, { status: 3 }, { notes: 'x'.repeat(5001) }, { services: Array(31).fill({ id: 's' }) }]) {
      await assertFails(setDoc(at('appointments/a2'), { ...apt, ...wrong }))
    }
    await assertFails(updateDoc(at('appointments/a1'), { value: 'muito' }))
    await assertSucceeds(updateDoc(at('appointments/a1'), { status: 'COMPLETED', campoNovo: 'qualquer' }))

    const fin = { type: 'INCOME', value: 180, date: now, description: 'Noiva', clientId: 'c1', appointmentId: 'a1' }
    await assertSucceeds(setDoc(at('financials/f1'), fin))
    for (const wrong of [{ value: null, date: 5 }, { value: true }, { description: 'x'.repeat(1001) }]) {
      await assertFails(setDoc(at('financials/f2'), { ...fin, ...wrong }))
    }

    const client = { firstName: 'Ana', lastName: 'Exemplo', phone: '(00) 90000-0001', tags: ['noiva'], log: [] }
    await assertSucceeds(setDoc(at('clients/c1'), client))
    for (const wrong of [{ firstName: 7 }, { allergies: 'x'.repeat(5001) }, { tags: Array(51).fill('t') }, { tags: 'noiva' }]) {
      await assertFails(setDoc(at('clients/c2'), { ...client, ...wrong }))
    }
    // Cadastro antigo, só com nome e telefone, e campos nulos passam
    await assertSucceeds(setDoc(at('clients/c3'), { firstName: 'Antiga', phone: '', notes: null, birthday: null }))
    for (const path of ['appointments/a1', 'financials/f1', 'clients/c1']) await assertSucceeds(deleteDoc(at(path)))
  })

  it('sem login, nada abre', async () => {
    const db = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(db, 'users/ana')))
    await assertFails(getDoc(doc(db, 'tenants/esp-ana')))
    await assertFails(getDocs(collection(db, 'tenants/esp-ana/clients')))
    await assertFails(setDoc(doc(db, 'tenants/esp-ana/clients/novo'), { value: 1 }))
  })

  it('a conta lê só o próprio cadastro, exista ou não', async () => {
    await assertSucceeds(getDoc(doc(as('ana'), 'users/ana')))
    await assertSucceeds(getDoc(doc(as('sem-cadastro'), 'users/sem-cadastro')))
    await assertFails(getDoc(doc(as('ana'), 'users/bia')))
    await assertFails(getDocs(collection(as('ana'), 'users')))
  })

  it('a conta nunca cria, altera ou apaga o próprio cadastro (só grava o último acesso)', async () => {
    await assertFails(setDoc(doc(as('sem-cadastro'), 'users/sem-cadastro'), { role: 'admin', tenantId: 'esp-ana' }))
    await assertFails(setDoc(doc(as('sem-cadastro'), 'users/sem-cadastro'), { role: 'suporte' }))
    await assertFails(updateDoc(doc(as('ana'), 'users/ana'), { tenantId: 'esp-bia' }))
    await assertFails(updateDoc(doc(as('ana'), 'users/ana'), { role: 'suporte' }))
    await assertFails(deleteDoc(doc(as('ana'), 'users/ana')))
  })

  it('a profissional grava o próprio último acesso, só com a hora do servidor', async () => {
    await assertSucceeds(updateDoc(doc(as('ana'), 'users/ana'), { ultimoAcesso: serverTimestamp() }))
    await assertFails(updateDoc(doc(as('ana'), 'users/ana'), { ultimoAcesso: Timestamp.fromDate(new Date(2020, 0, 1)) }))
    await assertFails(updateDoc(doc(as('ana'), 'users/ana'), { ultimoAcesso: 'ontem' }))
    // Junto com outro campo, ou no cadastro de outra conta, não
    await assertFails(updateDoc(doc(as('ana'), 'users/ana'), { ultimoAcesso: serverTimestamp(), pagoAte: Timestamp.fromDate(new Date(2030, 0, 1)) }))
    await assertFails(updateDoc(doc(as('ana'), 'users/bia'), { ultimoAcesso: serverTimestamp() }))
    await assertFails(updateDoc(doc(as('ana'), 'users/ana'), { ultimoAcesso: deleteField() }))
    // Conta de suporte ou com papel errado não grava
    await assertFails(updateDoc(doc(as('suporte'), 'users/suporte'), { ultimoAcesso: serverTimestamp() }))
    await assertFails(updateDoc(doc(as('papel-errado'), 'users/papel-errado'), { ultimoAcesso: serverTimestamp() }))
  })

  it('a profissional confirma a versão nova dos termos, só com a data da versão e a hora do servidor', async () => {
    const own = doc(as('ana'), 'users/ana')
    await assertSucceeds(updateDoc(own, { termos: TERMS_VERSION, termosEm: serverTimestamp() }))
    for (const termos of ['ontem', '2026-1-1', 20261223, null]) await assertFails(updateDoc(own, { termos, termosEm: serverTimestamp() }))
    await assertFails(updateDoc(own, { termos: TERMS_VERSION, termosEm: Timestamp.fromDate(new Date(2020, 0, 1)) }))
    await assertFails(updateDoc(own, { termos: TERMS_VERSION }))
    // Junto com outro campo, no cadastro de outra conta ou sem ser profissional, não
    await assertFails(updateDoc(own, { termos: TERMS_VERSION, termosEm: serverTimestamp(), pagoAte: Timestamp.fromDate(new Date(2030, 0, 1)) }))
    await assertFails(updateDoc(doc(as('ana'), 'users/bia'), { termos: TERMS_VERSION, termosEm: serverTimestamp() }))
    await assertFails(updateDoc(doc(as('suporte'), 'users/suporte'), { termos: TERMS_VERSION, termosEm: serverTimestamp() }))
  })

  it('a dona muda só o nome do espaço, com até 60 letras', async () => {
    const space = doc(as('ana'), 'tenants/esp-ana')
    await assertSucceeds(updateDoc(space, { name: 'Studio da Ana' }))
    await assertSucceeds(updateDoc(space, { name: 'a'.repeat(60) }))
    for (const name of ['', '   ', 'a'.repeat(61), 10, null, deleteField()]) await assertFails(updateDoc(space, { name }))
    await assertFails(updateDoc(space, { type: 'estetica' }))
    await assertFails(updateDoc(space, { name: 'Outro', type: 'estetica' }))
    await assertFails(updateDoc(space, { name: 'Outro', extra: 1 }))
    await assertFails(updateDoc(doc(as('bia'), 'tenants/esp-ana'), { name: 'Invadido' }))
    await assertFails(updateDoc(doc(env.unauthenticatedContext().firestore(), 'tenants/esp-ana'), { name: 'Invadido' }))
  })

  it('a dona lê o documento do espaço, mas não apaga, cria nem lista espaços', async () => {
    const db = as('ana')
    await assertSucceeds(getDoc(doc(db, 'tenants/esp-ana')))
    await assertFails(deleteDoc(doc(db, 'tenants/esp-ana')))
    await assertFails(setDoc(doc(db, 'tenants/novo'), { name: 'Novo' }))
    await assertFails(getDocs(collection(db, 'tenants')))
  })

  it('as coleções antigas da raiz e as desconhecidas ficam fechadas', async () => {
    const db = as('ana')
    for (const name of TENANT_COLLECTIONS) {
      await assertFails(getDocs(collection(db, name)))
      await assertFails(setDoc(doc(db, `${name}/novo`), { value: 1 }))
    }
    await assertFails(setDoc(doc(db, 'tenants/esp-ana/outra/1'), { value: 1 }))
    await assertFails(setDoc(doc(db, 'tenants/esp-ana/clients/1/sub/1'), { value: 1 }))
  })

  it('uma gravação com muitos itens passa, e misturar espaços é recusado por inteiro', async () => {
    const db = as('ana')
    const big = writeBatch(db)
    for (let i = 0; i < 120; i++) big.set(doc(db, `tenants/esp-ana/appointments/lote-${i}`), { i })
    await assertSucceeds(big.commit())

    const mixed = writeBatch(db)
    mixed.set(doc(db, 'tenants/esp-ana/clients/misturado'), { i: 1 })
    mixed.set(doc(db, 'tenants/esp-bia/clients/misturado'), { i: 1 })
    await assertFails(mixed.commit())
    expect((await getDoc(doc(db, 'tenants/esp-ana/clients/misturado'))).exists()).toBe(false)
  })

  describe('suporte', () => {
    /** A mesma gravação do app (frontend/src/lib/support.ts): registro e acesso juntos. */
    const enter = async (uid, tenantId, log = {}, access = {}) => {
      const db = as(uid)
      const entry = doc(collection(db, `tenants/${tenantId}/supportLog`))
      await runTransaction(db, async tx => {
        tx.set(entry, { uid, nome: 'Suporte', at: serverTimestamp(), ...log })
        tx.set(doc(db, `tenants/${tenantId}/supportAccess/${uid}`), { at: serverTimestamp(), logId: entry.id, ...access })
      })
      return entry
    }
    const accessSince = hours => env.withSecurityRulesDisabled(ctx => setDoc(
      doc(ctx.firestore(), 'tenants/esp-ana/supportAccess/suporte'),
      { at: Timestamp.fromMillis(Date.now() - hours * 3_600_000), logId: 'x' },
    ))

    it('sem o app autenticador no login, a conta de suporte não vê nada', async () => {
      const db = semCodigo('suporte')
      await assertSucceeds(getDoc(doc(db, 'users/suporte'))) // o próprio cadastro, para a tela abrir
      await assertFails(getDocs(collection(db, 'tenants')))
      await assertFails(getDocs(collection(db, 'users')))
      await assertFails(getDocs(collection(db, 'signupRequests')))
      await assertFails(setDoc(doc(db, 'tenants/esp-ana/supportLog/l1'), { uid: 'suporte', nome: 'Suporte', at: serverTimestamp() }))
      const sms = env.authenticatedContext('suporte', { firebase: { sign_in_provider: 'password', sign_in_second_factor: 'phone' } }).firestore()
      await assertFails(getDocs(collection(sms, 'tenants')))
    })

    it('lista espaços e contas, para escolher', async () => {
      const db = as('suporte')
      expect((await assertSucceeds(getDocs(collection(db, 'tenants')))).size).toBe(2)
      await assertSucceeds(getDocs(collection(db, 'users')))
    })

    it('depois de registrar a entrada, lê e edita as 7 coleções, só daquele espaço', async () => {
      const db = as('suporte')
      await assertSucceeds(enter('suporte', 'esp-ana'))
      for (const name of TENANT_COLLECTIONS) {
        await assertSucceeds(getDocs(collection(db, `tenants/esp-ana/${name}`)))
        await assertSucceeds(setDoc(doc(db, `tenants/esp-ana/${name}/2`), { value: 2 }))
        await assertSucceeds(updateDoc(doc(db, `tenants/esp-ana/${name}/2`), { value: 3 }))
        await assertSucceeds(deleteDoc(doc(db, `tenants/esp-ana/${name}/2`)))
        await assertFails(getDocs(collection(db, `tenants/esp-bia/${name}`)))
        await assertFails(updateDoc(doc(db, `tenants/esp-bia/${name}/1`), { value: 2 }))
      }
      await assertFails(setDoc(doc(db, 'tenants/esp-ana/outra/1'), { value: 1 }))
      await assertFails(getDocs(collection(db, 'clients')))
    })

    it('uma gravação do suporte com muitos itens passa', async () => {
      const db = as('suporte')
      await enter('suporte', 'esp-ana')
      const big = writeBatch(db)
      for (let i = 0; i < 120; i++) big.set(doc(db, `tenants/esp-ana/appointments/lote-${i}`), { i })
      await assertSucceeds(big.commit())
    })

    it('não abre o acesso sem criar um registro novo', async () => {
      const db = as('suporte')
      const access = doc(db, 'tenants/esp-ana/supportAccess/suporte')
      await assertFails(setDoc(access, { at: serverTimestamp(), logId: 'nao-existe' }))
      await assertFails(setDoc(access, { at: serverTimestamp() }))
      const entry = await enter('suporte', 'esp-ana')
      await assertFails(setDoc(access, { at: serverTimestamp(), logId: entry.id }))
      await assertFails(updateDoc(access, { at: serverTimestamp() }))
      await assertSucceeds(enter('suporte', 'esp-ana'))
      expect((await getDocs(collection(db, 'tenants/esp-ana/supportLog'))).size).toBe(2)
    })

    it('recusa registro ou acesso com outra pessoa, outro nome, outra hora ou campo a mais', async () => {
      const past = Timestamp.fromMillis(Date.now() - 60_000)
      const future = Timestamp.fromMillis(Date.now() + 86_400_000)
      for (const log of [{ uid: 'ana' }, { nome: 'Outra pessoa' }, { at: past }, { extra: 1 }]) {
        await assertFails(enter('suporte', 'esp-ana', log))
      }
      for (const access of [{ at: future }, { at: past }, { extra: 1 }]) await assertFails(enter('suporte', 'esp-ana', {}, access))
      const db = as('suporte')
      await assertFails(setDoc(doc(db, 'tenants/esp-ana/supportAccess/ana'), { at: serverTimestamp(), logId: 'x' }))
    })

    it('o registro nunca muda nem some, nem pelo suporte nem pela dona', async () => {
      const entry = await enter('suporte', 'esp-ana')
      for (const uid of ['suporte', 'ana']) {
        await assertFails(updateDoc(doc(as(uid), entry.path), { nome: 'Outro' }))
        await assertFails(setDoc(doc(as(uid), entry.path), { uid: 'suporte', nome: 'Suporte', at: serverTimestamp() }))
        await assertFails(deleteDoc(doc(as(uid), entry.path)))
      }
    })

    it('a dona vê o histórico do próprio espaço, e não cria registro nem acesso', async () => {
      await enter('suporte', 'esp-ana')
      const last = uid => getDocs(query(collection(as(uid), 'tenants/esp-ana/supportLog'), orderBy('at', 'desc'), limit(20)))
      expect((await assertSucceeds(last('ana'))).size).toBe(1)
      await assertFails(last('bia'))
      await assertFails(setDoc(doc(as('ana'), 'tenants/esp-ana/supportLog/n'), { uid: 'ana', nome: 'Ana', at: serverTimestamp() }))
      await assertFails(enter('ana', 'esp-ana'))
      await assertFails(enter('ana', 'esp-bia'))
    })

    it('o acesso vence em 8 horas', async () => {
      const clients = () => getDocs(collection(as('suporte'), 'tenants/esp-ana/clients'))
      await accessSince(SUPPORT_HOURS - 0.1)
      await assertSucceeds(clients())
      await accessSince(SUPPORT_HOURS + 0.1)
      await assertFails(clients())
      await assertFails(updateDoc(doc(as('suporte'), 'tenants/esp-ana/clients/1'), { value: 2 }))
      await assertFails(updateDoc(doc(as('suporte'), 'tenants/esp-ana'), { name: 'Outro' }))
    })

    it('muda nome e tipo do espaço só dentro dele, e nada mais', async () => {
      const space = doc(as('suporte'), 'tenants/esp-ana')
      await assertFails(updateDoc(space, { type: 'estetica' }))
      await enter('suporte', 'esp-ana')
      await assertSucceeds(updateDoc(space, { name: 'Studio da Ana', type: 'estetica' }))
      await assertSucceeds(updateDoc(space, { type: 'maquiagem' }))
      for (const type of ['outro', '', null, deleteField()]) await assertFails(updateDoc(space, { type }))
      await assertFails(updateDoc(space, { name: '   ' }))
      await assertFails(updateDoc(space, { createdAt: serverTimestamp() }))
      await assertFails(updateDoc(doc(as('suporte'), 'tenants/esp-bia'), { type: 'maquiagem' }))
      await assertFails(deleteDoc(space))
      await assertFails(setDoc(doc(as('suporte'), 'tenants/novo'), { name: 'Novo', type: 'maquiagem' }))
    })

    it('não grava em users: ninguém vira suporte nem muda de espaço pelo app', async () => {
      const db = as('suporte')
      await enter('suporte', 'esp-ana')
      await assertFails(updateDoc(doc(db, 'users/ana'), { role: 'suporte' }))
      await assertFails(updateDoc(doc(db, 'users/suporte'), { nome: 'Outro' }))
      await assertFails(setDoc(doc(db, 'users/nova'), { role: 'suporte' }))
      await assertFails(deleteDoc(doc(db, 'users/ana')))
    })
  })

  describe('assinatura', () => {
    const MINUTE = 60_000
    const DAY = 86_400_000
    /** Vencimento da ana, em milissegundos a partir de agora. */
    const due = async ms => {
      const paidUntil = new Date(Date.now() + ms)
      await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), 'users/ana'), { pagoAte: Timestamp.fromDate(paidUntil) }))
      return paidUntil
    }
    const writes = db => [
      () => setDoc(doc(db, 'tenants/esp-ana/clients/novo'), { value: 1 }),
      () => updateDoc(doc(db, 'tenants/esp-ana/clients/1'), { value: 2 }),
      () => deleteDoc(doc(db, 'tenants/esp-ana/clients/1')),
      () => updateDoc(doc(db, 'tenants/esp-ana'), { name: 'Outro nome' }),
    ]

    it.each([
      ['em dia', 30 * DAY],
      ['vencida, dentro da tolerância', MINUTE - GRACE_DAYS * DAY],
    ])('%s: grava normalmente, inclusive muitos itens de uma vez', async (_, ms) => {
      await due(ms)
      const db = as('ana')
      for (const write of writes(db)) await assertSucceeds(write())
      const big = writeBatch(db)
      for (let i = 0; i < 120; i++) big.set(doc(db, `tenants/esp-ana/appointments/lote-${i}`), { i })
      await assertSucceeds(big.commit())
    })

    it('vencida há mais de 5 dias: lê tudo e não grava nada', async () => {
      await due(-GRACE_DAYS * DAY - MINUTE)
      const db = as('ana')
      for (const name of TENANT_COLLECTIONS) {
        await assertSucceeds(getDocs(collection(db, `tenants/esp-ana/${name}`)))
        await assertFails(setDoc(doc(db, `tenants/esp-ana/${name}/novo`), { value: 1 }))
      }
      await assertSucceeds(getDoc(doc(db, 'tenants/esp-ana')))
      await assertSucceeds(getDocs(collection(db, 'tenants/esp-ana/supportLog')))
      for (const write of writes(db)) await assertFails(write())
      await assertFails(getDocs(collection(db, 'tenants/esp-bia/clients')))
    })

    it('o app e as regras concordam nos dois lados do limite', async () => {
      for (const ms of [MINUTE, -MINUTE]) {
        const paidUntil = await due(ms - GRACE_DAYS * DAY)
        const write = updateDoc(doc(as('ana'), 'tenants/esp-ana/clients/1'), { value: 2 })
        await (accessState(paidUntil, new Date()) === 'readOnly' ? assertFails(write) : assertSucceeds(write))
        expect(accessState(paidUntil, new Date())).toBe(ms > 0 ? 'late' : 'readOnly')
      }
    })

    it('o vencimento de uma conta não afeta outra, e o suporte ainda grava no espaço vencido', async () => {
      await due(-30 * DAY)
      await assertSucceeds(updateDoc(doc(as('bia'), 'tenants/esp-bia/clients/1'), { value: 2 }))
      await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'tenants/esp-ana/supportAccess/suporte'), { at: Timestamp.now(), logId: 'x' }))
      await assertSucceeds(updateDoc(doc(as('suporte'), 'tenants/esp-ana/clients/1'), { value: 2 }))
    })

    it('só o suporte muda o vencimento, e só com uma data ou tirando o campo', async () => {
      const later = Timestamp.fromMillis(Date.now() + 30 * DAY)
      await due(-30 * DAY)
      for (const uid of ['ana', 'bia', 'papel-errado', 'sem-cadastro']) {
        await assertFails(updateDoc(doc(as(uid), 'users/ana'), { pagoAte: later }))
        await assertFails(updateDoc(doc(as(uid), 'users/ana'), { pagoAte: deleteField() }))
      }
      const account = doc(as('suporte'), 'users/ana')
      for (const pagoAte of ['2027-01-10', 1, null, true]) await assertFails(updateDoc(account, { pagoAte }))
      await assertFails(updateDoc(account, { pagoAte: later, tenantId: 'esp-bia' }))
      await assertFails(updateDoc(account, { pagoAte: later, role: 'suporte' }))
      await assertFails(updateDoc(account, { pagoAte: later, renovaSozinha: true }))
      await assertFails(updateDoc(doc(as('suporte'), 'users/suporte'), { pagoAte: later }))
      await assertFails(updateDoc(doc(as('suporte'), 'users/sem-cadastro'), { pagoAte: later }))

      const write = () => updateDoc(doc(as('ana'), 'tenants/esp-ana/clients/1'), { value: 2 })
      await assertFails(write())
      await assertSucceeds(updateDoc(account, { pagoAte: later }))
      await assertSucceeds(write())
      await due(-30 * DAY)
      await assertSucceeds(updateDoc(account, { pagoAte: deleteField() }))
      await assertSucceeds(write())
    })

    it('só o suporte define o preço combinado, e nunca abaixo do mínimo do Asaas', async () => {
      await assertFails(updateDoc(doc(as('ana'), 'users/ana'), { precoMensal: 1 }))
      const account = doc(as('suporte'), 'users/ana')
      for (const precoMensal of [0, -1, 5, MIN_PRICE - 0.01, '39,90', null]) await assertFails(updateDoc(account, { precoMensal }))
      await assertSucceeds(updateDoc(account, { precoMensal: MIN_PRICE }))
      await assertSucceeds(updateDoc(account, { precoMensal: 39.9 }))
      await assertSucceeds(updateDoc(account, { precoMensal: deleteField() }))
    })
  })

  describe('servidor de cobrança', () => {
    const DAY = 86_400_000
    const inDays = days => Timestamp.fromMillis(Date.now() + days * DAY)
    const account = uid => doc(as('cobranca'), `users/${uid}`)
    beforeEach(() => env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'users/cobranca'), { role: 'cobranca' })
      await updateDoc(doc(ctx.firestore(), 'users/ana'), { pagoAte: inDays(1) })
    }))

    it('lê o cadastro de uma conta e aumenta o vencimento', async () => {
      await assertSucceeds(getDoc(account('ana')))
      await assertSucceeds(updateDoc(account('ana'), { pagoAte: inDays(30), renovaSozinha: true }))
      await assertSucceeds(updateDoc(account('ana'), { pagoAte: inDays(790), renovaSozinha: false }))
      await assertSucceeds(updateDoc(account('ana'), { renovaSozinha: true }))
    })

    it('depois de uma devolução, deixa só para consulta, e a conta para de gravar na hora', async () => {
      const write = () => updateDoc(doc(as('ana'), 'tenants/esp-ana/clients/1'), { value: 2 })
      await assertSucceeds(updateDoc(account('ana'), { pagoAte: inDays(30), renovaSozinha: true }))
      await assertSucceeds(write())
      const ended = Timestamp.fromDate(readOnlyFrom(new Date()))
      await assertFails(updateDoc(account('ana'), { pagoAte: ended }))
      await assertFails(updateDoc(account('ana'), { pagoAte: ended, renovaSozinha: true }))
      await assertFails(updateDoc(account('ana'), { pagoAte: ended, renovaSozinha: false, precoMensal: 20 }))
      for (const days of [20, 0, -1, 1 - GRACE_DAYS]) await assertFails(updateDoc(account('ana'), { pagoAte: inDays(days), renovaSozinha: false }))
      await assertSucceeds(updateDoc(account('ana'), { pagoAte: ended, renovaSozinha: false }))
      await assertFails(write())
      await assertSucceeds(getDoc(doc(as('ana'), 'tenants/esp-ana/clients/1')))
      // Uma assinatura nova libera de novo
      await assertSucceeds(updateDoc(account('ana'), { pagoAte: inDays(30), renovaSozinha: false }))
      await assertSucceeds(write())
    })

    it('não diminui para outra data, não tira, não exagera e não muda mais nada', async () => {
      for (const pagoAte of [inDays(0), inDays(810), '2027-01-10', null, deleteField()]) {
        await assertFails(updateDoc(account('ana'), { pagoAte, renovaSozinha: false }))
      }
      await assertFails(updateDoc(account('ana'), { pagoAte: inDays(30), renovaSozinha: 'sim' }))
      for (const change of [{ role: 'suporte' }, { tenantId: 'esp-bia' }, { precoMensal: 1 }, { nome: 'Outra' }]) {
        await assertFails(updateDoc(account('ana'), { pagoAte: inDays(30), renovaSozinha: false, ...change }))
      }
      await assertFails(deleteDoc(account('ana')))
      await assertFails(setDoc(account('nova'), { role: 'admin', tenantId: 'nova', pagoAte: inDays(14) }))
    })

    it('conta sem vencimento, do suporte ou dela mesma fica como está', async () => {
      for (const uid of ['bia', 'suporte', 'cobranca']) {
        await assertFails(updateDoc(account(uid), { pagoAte: inDays(30), renovaSozinha: false }))
        await assertFails(updateDoc(account(uid), { pagoAte: inDays(-30), renovaSozinha: false }))
      }
      await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), 'users/bia'), { pagoAte: null }))
      await assertFails(updateDoc(account('bia'), { pagoAte: inDays(-30), renovaSozinha: false }))
      await assertFails(updateDoc(account('bia'), { renovaSozinha: false }))
    })

    it('não vê dados de nenhum espaço, nem lista contas, espaços ou cadastros', async () => {
      const db = as('cobranca')
      for (const name of ['users', 'tenants', 'signupRequests', 'tenants/esp-ana/supportLog']) await assertFails(getDocs(collection(db, name)))
      await assertFails(getDoc(doc(db, 'tenants/esp-ana')))
      for (const name of TENANT_COLLECTIONS) {
        await assertFails(getDocs(collection(db, `tenants/esp-ana/${name}`)))
        await assertFails(setDoc(doc(db, `tenants/esp-ana/${name}/1`), { value: 2 }))
      }
    })
  })

  describe('cadastro', () => {
    const person = (uid, email_verified = true) => env.authenticatedContext(uid, { email: `${uid}@exemplo.com`, email_verified }).firestore()
    const request = (uid, change = {}) => ({
      nome: 'Pessoa Nova', email: `${uid}@exemplo.com`, whatsapp: '00900000000', negocio: 'Studio Novo', type: 'estetica', termos: TERMS_VERSION,
      status: 'pendente', createdAt: serverTimestamp(), ...change,
    })
    const send = (uid, change, verified) => setDoc(doc(person(uid, verified), `signupRequests/${uid}`), request(uid, change))
    const refuse = (by, uid) => updateDoc(doc(as(by), `signupRequests/${uid}`), { status: 'recusado', reviewedBy: by, reviewedAt: serverTimestamp() })
    /** A mesma gravação do app (frontend/src/lib/signup.ts): espaço, conta e pedido juntos. */
    const approve = (by, uid, { tenant = {}, user = {}, change = {} } = {}) => {
      const db = as(by)
      return runTransaction(db, async tx => {
        if (tenant) tx.set(doc(db, `tenants/${uid}`), { name: 'Studio Novo', type: 'estetica', createdAt: serverTimestamp(), ...tenant })
        if (user) tx.set(doc(db, `users/${uid}`), { role: 'admin', tenantId: uid, nome: 'Pessoa Nova', email: `${uid}@exemplo.com`, pagoAte: trialEnd(new Date()), ...user })
        if (change) tx.update(doc(db, `signupRequests/${uid}`), { status: 'aprovado', reviewedBy: by, reviewedAt: serverTimestamp(), ...change })
      })
    }

    it('só envia com o e-mail confirmado', async () => {
      await assertFails(send('nova', {}, false))
      await assertSucceeds(send('nova'))
    })

    it('recusa campo inválido, a mais ou a menos', async () => {
      const invalid = [
        { status: 'aprovado' }, { status: 'recusado' }, { type: 'outro' }, { email: 'outra@exemplo.com' }, { email: null },
        { nome: '' }, { nome: '   ' }, { nome: 1 }, { nome: 'a'.repeat(SIGNUP_NAME_MAX + 1) },
        { negocio: '' }, { negocio: 'a'.repeat(TENANT_NAME_MAX + 1) },
        { whatsapp: '' }, { whatsapp: '(00) 90000-0000' }, { whatsapp: '1'.repeat(9) }, { whatsapp: '1'.repeat(12) }, { whatsapp: 11900000000 },
        { termos: '' }, { termos: true }, { termos: 'sim' }, { termos: `${TERMS_VERSION} ` },
        { createdAt: Timestamp.fromMillis(0) }, { role: 'suporte' }, { reviewedBy: 'nova' },
      ]
      for (const change of invalid) await assertFails(send('nova', change))
      for (const field of Object.keys(request('nova'))) {
        const { [field]: _, ...rest } = request('nova')
        await assertFails(setDoc(doc(person('nova'), 'signupRequests/nova'), rest))
      }
    })

    it('ninguém pede por outra pessoa, e quem já tem conta não pede', async () => {
      await assertFails(setDoc(doc(person('nova'), 'signupRequests/outra'), request('nova')))
      await assertFails(send('ana'))
      await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), 'signupRequests/nova'), request('nova')))
    })

    it('depois de enviar, só lê o próprio pedido', async () => {
      const own = doc(person('nova'), 'signupRequests/nova')
      await assertSucceeds(getDoc(own))
      await send('nova')
      await assertSucceeds(getDoc(own))
      await assertFails(updateDoc(own, { status: 'aprovado' }))
      await assertFails(updateDoc(own, { negocio: 'Outro' }))
      await assertFails(setDoc(own, request('nova', { negocio: 'Outro' })))
      await assertFails(deleteDoc(own))
      await assertFails(getDoc(doc(person('outra'), 'signupRequests/nova')))
      await assertFails(getDocs(collection(person('nova'), 'signupRequests')))
      await assertFails(getDoc(doc(as('ana'), 'signupRequests/nova')))
    })

    it('em análise ou recusada, não acessa nada', async () => {
      await send('nova')
      const closed = async () => {
        const db = person('nova')
        for (const path of ['tenants/nova', 'tenants/esp-ana', 'tenants/nova/clients/1', 'tenants/esp-ana/clients/1', 'users/ana']) {
          await assertFails(getDoc(doc(db, path)))
        }
        await assertFails(getDocs(collection(db, 'tenants')))
        await assertFails(setDoc(doc(db, 'tenants/nova'), { name: 'Studio Novo', type: 'estetica', createdAt: serverTimestamp() }))
        await assertFails(setDoc(doc(db, 'tenants/nova/clients/1'), { value: 1 }))
        await assertFails(setDoc(doc(db, 'users/nova'), { role: 'admin', tenantId: 'nova', nome: 'Pessoa Nova', email: 'nova@exemplo.com' }))
      }
      await closed()
      await refuse('suporte', 'nova')
      await closed()
    })

    it('o suporte vê a fila e aprova: nasce um espaço vazio, só dela', async () => {
      await send('nova')
      const queue = query(collection(as('suporte'), 'signupRequests'), where('status', '==', 'pendente'), limit(50))
      expect((await assertSucceeds(getDocs(queue))).size).toBe(1)
      await assertSucceeds(approve('suporte', 'nova'))
      const db = person('nova')
      expect((await assertSucceeds(getDocs(collection(db, 'tenants/nova/clients')))).size).toBe(0)
      await assertSucceeds(setDoc(doc(db, 'tenants/nova/clients/1'), { value: 1 }))
      await assertFails(getDocs(collection(db, 'tenants/esp-ana/clients')))
    })

    it('depois de aprovado, o pedido sai da fila, lida direto do servidor como no app', async () => {
      const db = lite.getFirestore(initializeApp({ projectId: 'demo-regras' }, 'leitura-direta'))
      lite.connectFirestoreEmulator(db, '127.0.0.1', 8085, { mockUserToken: { sub: 'suporte', firebase: { sign_in_provider: 'password', sign_in_second_factor: 'totp' } } })
      const queue = async status => (await lite.getDocs(lite.query(lite.collection(db, 'signupRequests'), lite.where('status', '==', status), lite.limit(50)))).docs.map(d => d.id)
      await send('nova')
      await send('outra')
      expect(await queue('pendente')).toEqual(['nova', 'outra'])
      await approve('suporte', 'nova')
      expect([await queue('pendente'), await queue('aprovado')]).toEqual([['outra'], ['nova']])
      expect((await lite.getDocs(lite.collection(db, 'tenants'))).size).toBe(3)
      // Uma tela velha ainda pode mostrar o pedido: aprovar de novo é recusado, e a conta não muda
      const account = async () => (await getDoc(doc(as('suporte'), 'users/nova'))).data()
      await updateDoc(doc(as('suporte'), 'users/nova'), { pagoAte: Timestamp.fromMillis(Date.now() + 300 * 86_400_000), precoMensal: 34.9 })
      const before = await account()
      await assertFails(approve('suporte', 'nova'))
      expect(await account()).toEqual(before)
    })

    it('só o suporte aprova ou recusa', async () => {
      await send('nova')
      for (const uid of ['nova', 'ana', 'sem-cadastro']) {
        await assertFails(approve(uid, 'nova'))
        await assertFails(refuse(uid, 'nova'))
      }
    })

    it('aprovação pela metade ou sem pedido é recusada', async () => {
      await assertFails(approve('suporte', 'nova', { change: null }))
      await send('nova')
      for (const part of [{ tenant: null }, { user: null }, { change: null }, { tenant: null, user: null }, { user: null, change: null }, { tenant: null, change: null }]) {
        await assertFails(approve('suporte', 'nova', part))
      }
      expect((await getDoc(doc(as('suporte'), 'tenants/nova'))).exists()).toBe(false)
    })

    it('a aprovação não promove a suporte, não dá outro espaço e não muda o pedido', async () => {
      await send('nova')
      const changes = [
        { user: { role: 'suporte' } }, { user: { tenantId: 'esp-ana' } }, { user: { nome: 'Outra' } }, { user: { email: 'outra@exemplo.com' } }, { user: { extra: 1 } },
        ...[new Date(), new Date(Date.now() + (TRIAL_DAYS + 3) * 86_400_000), null, 'sempre'].map(pagoAte => ({ user: { pagoAte } })),
        { tenant: { name: 'Outro' } }, { tenant: { type: 'maquiagem' } }, { tenant: { extra: 1 } }, { tenant: { createdAt: Timestamp.fromMillis(0) } },
        { change: { reviewedBy: 'ana' } }, { change: { reviewedAt: Timestamp.fromMillis(0) } }, { change: { nome: 'Outra' } },
      ]
      for (const change of changes) await assertFails(approve('suporte', 'nova', change))
    })

    it('a aprovação precisa dar o teste grátis, e nunca um acesso sem vencimento', async () => {
      await send('nova')
      const db = as('suporte')
      await assertFails(runTransaction(db, async tx => {
        tx.set(doc(db, 'tenants/nova'), { name: 'Studio Novo', type: 'estetica', createdAt: serverTimestamp() })
        tx.set(doc(db, 'users/nova'), { role: 'admin', tenantId: 'nova', nome: 'Pessoa Nova', email: 'nova@exemplo.com' })
        tx.update(doc(db, 'signupRequests/nova'), { status: 'aprovado', reviewedBy: 'suporte', reviewedAt: serverTimestamp() })
      }))
    })

    it('recusa pode virar aprovação, mas aprovação não se repete nem se desfaz', async () => {
      await send('nova')
      await assertSucceeds(refuse('suporte', 'nova'))
      await assertFails(refuse('suporte', 'nova'))
      await assertSucceeds(approve('suporte', 'nova'))
      await assertFails(approve('suporte', 'nova'))
      await assertFails(refuse('suporte', 'nova'))
      await assertFails(deleteDoc(doc(as('suporte'), 'signupRequests/nova')))
    })
  })
})

describe('firestore-antigo.rules', () => {
  let env
  beforeAll(async () => {
    env = await startEnv('demo-antigo', rulesFile('firestore-antigo.rules').replace("== 'UID_DA_DONA'", "== 'dona'"))
    await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'clients/1'), { firstName: 'x' }))
  })
  afterAll(() => env.cleanup())

  it('a dona lê para o backup, mas nem ela grava', async () => {
    const db = env.authenticatedContext('dona').firestore()
    await assertSucceeds(getDocs(collection(db, 'clients')))
    await assertFails(setDoc(doc(db, 'clients/2'), { firstName: 'y' }))
    await assertFails(updateDoc(doc(db, 'clients/1'), { firstName: 'y' }))
    await assertFails(deleteDoc(doc(db, 'clients/1')))
  })

  it('outra conta ou sem login não lê', async () => {
    await assertFails(getDocs(collection(env.authenticatedContext('outra').firestore(), 'clients')))
    await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), 'clients')))
  })
})

// A troca de "só leitura" para "volta a gravar" é feita à mão no Console: o texto do comentário precisa funcionar
it('para voltar atrás, a troca descrita no arquivo libera a gravação da dona', async () => {
  const rules = rulesFile('firestore-antigo.rules')
    .replace("== 'UID_DA_DONA'", "== 'dona'")
    .replace('\n      allow write: if false;', '\n      allow write: if ehDona();')
  const env = await startEnv('demo-volta', rules)
  await assertSucceeds(setDoc(doc(env.authenticatedContext('dona').firestore(), 'clients/2'), { firstName: 'y' }))
  await assertFails(setDoc(doc(env.authenticatedContext('outra').firestore(), 'clients/3'), { firstName: 'y' }))
  await env.cleanup()
})
