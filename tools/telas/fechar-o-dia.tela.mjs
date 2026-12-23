import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

test('fecha o dia: Feito com Pix soma no recebido', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)

  await page.getByRole('link', { name: /Fechar o dia/ }).click()
  await page.waitForURL('**/close-day')
  const resumo = page.getByRole('region', { name: 'Resumo do dia' })
  await expect(resumo).toContainText('R$ 0')

  await expect(page.getByText('0 de 1 marcado')).toBeVisible()
  await page.getByRole('button', { name: 'Feito' }).first().click()
  await expect(page.getByText('1 de 1 marcado')).toBeVisible()
  const pagamento = page.getByLabel('Forma de pagamento de Cliente Exemplo Dois')
  // Uma linha inteira, para o nome da forma de pagamento caber
  const { width } = await pagamento.boundingBox()
  expect(width).toBeGreaterThan(280)
  await pagamento.selectOption({ label: 'Pix' })
  await expect(resumo).toContainText('R$ 180')
  await expect(resumo).toContainText('Pix R$ 180')
  await semProblemasGraves(page)
  conferir()
})
