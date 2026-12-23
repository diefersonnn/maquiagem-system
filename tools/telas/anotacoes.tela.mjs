import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

test('anotação com data no perfil: anotar e apagar segurando', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.getByRole('link', { name: 'Clientes' }).click()
  await page.getByLabel(/Buscar/).fill('Cliente Exemplo Três')
  await page.getByText('Cliente Exemplo Três').first().click()
  await page.waitForURL('**/cliente**')

  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  await page.getByLabel('Nova anotação').fill('Gostou do batom nude')
  await page.getByRole('button', { name: 'Anotar com a data de hoje' }).click()
  await expect(page.getByRole('listitem').getByText('Gostou do batom nude')).toBeVisible()
  await expect(page.getByLabel('Nova anotação')).toHaveValue('')
  await page.getByRole('button', { name: 'Fechar aviso' }).click()
  await semProblemasGraves(page)

  // Um toque só explica: apagar não tem volta
  const apagar = page.getByRole('button', { name: `Apagar a anotação de ${hoje}` })
  await apagar.click()
  await expect(page.getByText(/Segure para apagar a anotação/)).toBeVisible()
  await expect(page.getByRole('listitem').getByText('Gostou do batom nude')).toBeVisible()

  await apagar.hover()
  await page.mouse.down()
  await expect(page.getByText('Anotação apagada')).toBeVisible()
  await page.mouse.up()
  await expect(page.getByRole('listitem').getByText('Gostou do batom nude')).toBeHidden()
  conferir()
})
