// A agenda vem do aparelho e o banco manda só o que mudou (frontend/src/lib/agenda.tsx).
import { expect, test } from '@playwright/test'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore'
import { entrar, semErrosNoConsole } from './ajuda.mjs'
import { CONTA, PROJECT } from './preparar.mjs'

let app, db, base
test.beforeAll(async () => {
  app = initializeApp({ projectId: PROJECT }, 'agenda-unica')
  db = getFirestore(app)
  base = `tenants/${(await getAuth(app).getUserByEmail(CONTA.email)).uid}`
})
test.afterAll(async () => {
  await db.doc(`${base}/appointments/au-novo`).delete()
  await db.doc(`${base}/settings/apagados`).delete()
  await deleteApp(app)
})

test('ao reabrir, um atendimento criado e depois excluído em outro aparelho aparece e some', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  const main = page.getByRole('main')
  await expect(main.getByText('Cliente Exemplo Dois').first()).toBeVisible()
  await expect(main.getByText('Serviço do teste da agenda')).toBeHidden()

  // Criado por outro aparelho só com createdAt (sem updatedAt)
  const hoje = new Date(); hoje.setHours(23, 30, 0, 0)
  await db.doc(`${base}/appointments/au-novo`).set({
    clientId: 'ex-cliente-3', clientName: 'Cliente Exemplo Três', serviceId: 'au-servico', serviceName: 'Serviço do teste da agenda', paymentMethodId: null,
    date: Timestamp.fromDate(hoje), value: 650.5, deposit: 0, notes: null, status: 'SCHEDULED', createdAt: FieldValue.serverTimestamp(),
  })
  await page.reload()
  await expect(main.getByText('Serviço do teste da agenda').first()).toBeVisible()

  // Excluído em outro aparelho: o app anota o id em settings/apagados
  await db.batch()
    .delete(db.doc(`${base}/appointments/au-novo`))
    .set(db.doc(`${base}/settings/apagados`), { v: { 'au-novo': FieldValue.serverTimestamp() } }, { merge: true })
    .commit()
  await page.reload()
  await expect(main.getByText('Cliente Exemplo Dois').first()).toBeVisible()
  await expect(main.getByText('Serviço do teste da agenda')).toBeHidden()
  conferir()
})
