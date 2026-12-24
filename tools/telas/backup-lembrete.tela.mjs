import { expect, test } from '@playwright/test'
import { entrar } from './ajuda.mjs'
import { NOVA } from './preparar.mjs'

test('o lembrete de backup espera a primeira cliente', async ({ page }) => {
  await entrar(page, NOVA)
  await expect(page.getByRole('link', { name: /Comece pelos seus serviços/ })).toBeVisible()
  await expect(page.getByText('Hora do backup da semana')).toHaveCount(0)
})

test('com dados, o lembrete aparece', async ({ page }) => {
  await entrar(page)
  await expect(page.getByText('Hora do backup da semana')).toBeVisible()
})
