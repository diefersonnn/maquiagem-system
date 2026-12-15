import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import {
  collection, deleteDoc, deleteField, doc, getDoc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp, setDoc,
  Timestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { TENANT_COLLECTIONS, TENANT_NAME_MAX, TENANT_TYPES as APP_TYPES } from '../frontend/src/lib/domain/tenant.ts'
import { SUPPORT_HOURS } from '../frontend/src/lib/domain/support.ts'
import { COLLECTIONS, TENANT_TYPES } from './migracao.mjs'

const rulesFile = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')
const startEnv = (projectId, rules) =>
  initializeTestEnvironment({ projectId, firestore: { rules, host: '127.0.0.1', port: 8085 } })

it('a lista de coleções é a mesma no app, na migração e nas regras', () => {
  expect(COLLECTIONS).toEqual([...TENANT_COLLECTIONS])
  const inRules = rulesFile('firestore.rules').match(/colecao in \[([^\]]+)\]/)[1].match(/\w+/g)
  expect(inRules).toEqual([...TENANT_COLLECTIONS])
})

it('os tipos e o limite do nome são os mesmos no app, na migração e nas regras', () => {
  const rules = rulesFile('firestore.rules')
  expect(TENANT_TYPES).toEqual([...APP_TYPES])
  expect(rules.match(/data\.type in \[([^\]]+)\]/)[1].match(/\w+/g)).toEqual([...APP_TYPES])
  expect(rules).toContain(`name.size() <= ${TENANT_NAME_MAX}`)
})

it('a validade do acesso do suporte é a mesma no app e nas regras', () => {
  expect(rulesFile('firestore.rules')).toContain(`duration.value(${SUPPORT_HOURS}, 'h')`)
})

describe('firestore.rules', () => {
  let env
  const as = uid => env.authenticatedContext(uid).firestore()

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

  it('a conta nunca cria, altera ou apaga o próprio cadastro', async () => {
    await assertFails(setDoc(doc(as('sem-cadastro'), 'users/sem-cadastro'), { role: 'admin', tenantId: 'esp-ana' }))
    await assertFails(setDoc(doc(as('sem-cadastro'), 'users/sem-cadastro'), { role: 'suporte' }))
    await assertFails(updateDoc(doc(as('ana'), 'users/ana'), { tenantId: 'esp-bia' }))
    await assertFails(updateDoc(doc(as('ana'), 'users/ana'), { role: 'suporte' }))
    await assertFails(deleteDoc(doc(as('ana'), 'users/ana')))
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
