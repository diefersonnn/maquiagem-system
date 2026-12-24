// Lista de Clientes longa: desenha 100 de cada vez, com "Mostrar mais" (e mais ao rolar até o fim).
import { expect, test } from '@playwright/test'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { entrar, semErrosNoConsole } from './ajuda.mjs'
import { CONTA, PROJECT } from './preparar.mjs'

const ids = Array.from({ length: 120 }, (_, i) => `ll-${String(i).padStart(3, '0')}`)
let app, db, base
test.beforeAll(async () => {
  app = initializeApp({ projectId: PROJECT }, 'lista-longa')
  db = getFirestore(app)
  base = `tenants/${(await getAuth(app).getUserByEmail(CONTA.email)).uid}`
  const batch = db.batch()
  ids.forEach((id, i) => batch.set(db.doc(`${base}/clients/${id}`), {
    firstName: 'Zuleica', lastName: `Lote ${String(i).padStart(3, '0')}`, contactType: 'whatsapp', phone: '',
    createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
  }))
  await batch.commit()
})
test.afterAll(async () => {
  const batch = db.batch()
  ids.forEach(id => batch.delete(db.doc(`${base}/clients/${id}`)))
  await batch.commit()
  await deleteApp(app)
})

test('mostra 100 de cada vez e o resto com Mostrar mais', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.getByRole('link', { name: 'Clientes' }).first().click()
  const main = page.getByRole('main')
  await expect(main.getByText('Zuleica Lote 000')).toBeVisible()
  await expect(main.getByText('Zuleica Lote 119')).toHaveCount(0)
  await main.getByRole('button', { name: /Mostrar mais \(\d+ cadastros\)/ }).click()
  await expect(main.getByText('Zuleica Lote 119')).toBeVisible()
  await expect(main.getByRole('button', { name: /Mostrar mais/ })).toHaveCount(0)

  // A busca procura em todos, não só nos desenhados
  await page.getByLabel('Buscar cliente').fill('Lote 118')
  await expect(main.getByText('Zuleica Lote 118')).toBeVisible()
  conferir()
})
