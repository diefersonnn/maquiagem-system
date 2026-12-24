// O cadastro de clientes vem do aparelho e o banco manda só o que mudou (frontend/src/lib/syncedClients.ts).
import { expect, test } from '@playwright/test'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { entrar, semErrosNoConsole } from './ajuda.mjs'
import { CONTA, PROJECT } from './preparar.mjs'

let app, db, base
test.beforeAll(async () => {
  app = initializeApp({ projectId: PROJECT }, 'clientes-sincronia')
  db = getFirestore(app)
  base = `tenants/${(await getAuth(app).getUserByEmail(CONTA.email)).uid}`
  await db.doc(`${base}/clients/cs-temporaria`).set({ firstName: 'Cliente', lastName: 'Temporária', contactType: 'whatsapp', phone: '', createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() })
})
test.afterAll(async () => {
  await db.doc(`${base}/clients/ex-cliente-2`).update({ lastName: 'Exemplo Dois' })
  await db.doc(`${base}/settings/apagados`).delete()
  await deleteApp(app)
})

test('ao reabrir, mostra o guardado e recebe só as mudanças, inclusive exclusões', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.goto('/clients')
  await expect(page.getByText('Cliente Temporária')).toBeVisible()
  await expect(page.getByText('Cliente Exemplo Dois', { exact: true })).toBeVisible()

  // Mudança feita em outro aparelho (updatedAt novo) chega ao reabrir
  await db.doc(`${base}/clients/ex-cliente-2`).update({ lastName: 'Exemplo Dois Novo', updatedAt: FieldValue.serverTimestamp() })
  await page.reload()
  await expect(page.getByText('Cliente Exemplo Dois Novo')).toBeVisible()
  await expect(page.getByText('Cliente Exemplo Um')).toBeVisible()

  // Exclusão feita em outro aparelho: o app anota o id em settings/apagados
  await db.batch()
    .delete(db.doc(`${base}/clients/cs-temporaria`))
    .set(db.doc(`${base}/settings/apagados`), { v: { 'cs-temporaria': FieldValue.serverTimestamp() } }, { merge: true })
    .commit()
  await page.reload()
  await expect(page.getByText('Cliente Exemplo Um')).toBeVisible()
  await expect(page.getByText('Cliente Temporária')).toBeHidden()
  conferir()
})
