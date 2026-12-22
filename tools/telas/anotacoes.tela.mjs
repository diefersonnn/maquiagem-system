import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

test('anotação com data no perfil: anotar e apagar', async ({ page }) => {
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

  await page.getByRole('button', { name: `Apagar a anotação de ${hoje}` }).click()
  await expect(page.getByRole('listitem').getByText('Gostou do batom nude')).toBeHidden()
  conferir()
})
