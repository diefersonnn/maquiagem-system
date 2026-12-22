import { expect, test } from '@playwright/test'
import { entrar } from './ajuda.mjs'

test('oferece atualizar quando sai versão nova', async ({ page }) => {
  await entrar(page)
  await expect(page.getByText('Tem versão nova do app')).toBeHidden()

  // Simula a publicação de outra versão e a volta para o app
  await page.route('**/versao.json', route => route.fulfill({ json: { version: 'outra-versao' } }))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText('Tem versão nova do app')).toBeVisible()

  await page.unroute('**/versao.json')
  await page.getByRole('button', { name: /Tocar para atualizar/ }).click()
  await page.waitForLoadState('load')
  await expect(page.getByText('Tem versão nova do app')).toBeHidden()
})
