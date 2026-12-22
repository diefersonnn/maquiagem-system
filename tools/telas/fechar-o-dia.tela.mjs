import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

test('fecha o dia: Feito com Pix soma no recebido', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)

  await page.getByRole('link', { name: /Fechar o dia/ }).click()
  await page.waitForURL('**/close-day')
  const resumo = page.getByRole('region', { name: 'Resumo do dia' })
  await expect(resumo).toContainText('R$ 0')

  await page.getByRole('button', { name: 'Feito' }).first().click()
  await page.getByLabel('Forma de pagamento de Cliente Exemplo Dois').selectOption({ label: 'Pix' })
  await expect(resumo).toContainText('R$ 180')
  await expect(resumo).toContainText('Pix R$ 180')
  await semProblemasGraves(page)
  conferir()
})
