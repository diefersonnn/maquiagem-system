import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole } from './ajuda.mjs'
import { CONTA } from './preparar.mjs'

test('trocar a senha pede o mesmo mínimo do cadastro', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.goto('/settings?tab=perfil')
  await expect(page.getByText('Pelo menos 8 caracteres.')).toBeVisible()
  await page.getByLabel('Senha atual').fill(CONTA.password)
  await page.getByLabel('Nova senha', { exact: true }).fill('abc1234')
  await page.getByLabel('Repita a nova senha').fill('abc1234')
  await page.getByRole('button', { name: 'Trocar senha' }).click()
  await expect(page.getByText('A nova senha precisa ter pelo menos 8 caracteres')).toBeVisible()
  conferir()
})
