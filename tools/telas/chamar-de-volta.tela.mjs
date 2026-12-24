// Chamar de volta usa a contagem de visitas pronta (settings/visitas) em vez de ler todos os atendimentos.
import { expect, test } from '@playwright/test'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { entrar, semErrosNoConsole } from './ajuda.mjs'
import { CONTA, PROJECT } from './preparar.mjs'

let app, db, base
test.beforeAll(async () => {
  app = initializeApp({ projectId: PROJECT }, 'chamar-de-volta')
  db = getFirestore(app)
  const { uid } = await getAuth(app).getUserByEmail(CONTA.email)
  base = `tenants/${uid}`
  const d = new Date(); d.setDate(d.getDate() - 90); d.setHours(10, 0, 0, 0)
  await db.doc(`${base}/clients/cv-sumida`).set({ firstName: 'Cliente', lastName: 'Sumida', contactType: 'whatsapp', phone: '(00) 90000-0090', createdAt: Timestamp.fromDate(d), updatedAt: Timestamp.fromDate(d) })
  await db.doc(`${base}/appointments/cv-antigo`).set({
    clientId: 'cv-sumida', clientName: 'Cliente Sumida', serviceId: 'ex-servico-1', serviceName: 'Maquiagem social (exemplo)', paymentMethodId: null,
    date: Timestamp.fromDate(d), value: 180, deposit: 0, notes: null, status: 'SCHEDULED', createdAt: Timestamp.fromDate(d), updatedAt: Timestamp.fromDate(d),
  })
  await db.doc(`${base}/settings/visitas`).delete()
})
test.afterAll(async () => {
  const fins = await db.collection(`${base}/financials`).where('appointmentId', '==', 'cv-antigo').get()
  await Promise.all([...fins.docs.map(f => f.ref.delete()), db.doc(`${base}/appointments/cv-antigo`).delete(), db.doc(`${base}/clients/cv-sumida`).delete(), db.doc(`${base}/settings/visitas`).delete()])
  await deleteApp(app)
})

test('a contagem de visitas é feita uma vez e acompanha o atendimento marcado como feito', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.goto('/clients?filtro=voltar')
  await expect(page.getByText('Ninguém para chamar agora')).toBeVisible()

  // A primeira abertura conta tudo e guarda
  await expect.poll(async () => (await db.doc(`${base}/settings/visitas`).get()).get('countedAt')).toBeTruthy()
  const contada = (await db.doc(`${base}/settings/visitas`).get()).get('v')
  expect(contada['ex-cliente-1'][0]).toBe(1)
  expect(contada['cv-sumida']).toBeUndefined()

  // Feito num atendimento de 90 dias atrás: ela aparece sem recontar tudo
  await page.goto('/cliente?id=cv-sumida')
  await page.getByRole('main').getByText('Maquiagem social (exemplo)').first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Feito' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect.poll(async () => (await db.doc(`${base}/settings/visitas`).get()).get('v')['cv-sumida']?.[0]).toBe(1)

  await page.goto('/clients?filtro=voltar')
  const linha = page.getByRole('link', { name: /Cliente Sumida/ })
  await expect(linha).toBeVisible()
  await expect(linha).toContainText('1 visita · há 90 dias')
  conferir()
})
