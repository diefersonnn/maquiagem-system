import { expect, test } from '@playwright/test'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { semProblemasGraves } from './ajuda.mjs'
import { PROJECT } from './preparar.mjs'

const SUPORTE = { email: 'suporte@exemplo.test', password: 'senha-de-teste-123', name: 'Suporte Exemplo' }

test.beforeAll(async () => {
  const app = initializeApp({ projectId: PROJECT }, 'segundo-fator')
  try {
    const user = await getAuth(app).createUser({ email: SUPORTE.email, password: SUPORTE.password, emailVerified: true, displayName: SUPORTE.name })
    await getFirestore(app).doc(`users/${user.uid}`).set({ role: 'suporte', nome: SUPORTE.name, email: SUPORTE.email })
  } finally {
    await deleteApp(app)
  }
})

test('o suporte vê como ligar o app autenticador, e a senha é conferida antes', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(SUPORTE.email)
  await page.getByLabel('Senha', { exact: true }).fill(SUPORTE.password)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Escolher espaço' })).toBeVisible()

  const painel = page.getByRole('region', { name: 'App autenticador' })
  await expect(painel).toContainText('quem descobrir a senha não entra sem o seu celular')
  await painel.getByRole('button', { name: 'Ligar o app autenticador' }).click()
  await painel.getByLabel('Confirme a senha desta conta').fill('senha-errada-000')
  await painel.getByRole('button', { name: 'Continuar' }).click()
  await expect(painel.getByRole('alert')).toContainText('Senha incorreta')
  await semProblemasGraves(page)
  await painel.getByRole('button', { name: 'Cancelar' }).click()
  await expect(painel.getByRole('button', { name: 'Ligar o app autenticador' })).toBeVisible()
})
