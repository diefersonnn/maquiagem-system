import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'
import { CONTA } from './preparar.mjs'

test('login sem problemas de acessibilidade graves', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
  await semProblemasGraves(page)
})

test('entra e vê o dia em Hoje', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await expect(page.getByRole('heading', { name: new RegExp(CONTA.name) })).toBeVisible()
  await expect(page.getByText('Cliente Exemplo Dois').first()).toBeVisible()
  await expect(page.getByText(/1 sem desfecho/)).toBeVisible()
  await semProblemasGraves(page)
  conferir()
})

test('senha errada mostra o motivo', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(CONTA.email)
  await page.getByLabel('Senha', { exact: true }).fill('senha-errada-000')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByText('E-mail ou senha incorretos')).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
})
