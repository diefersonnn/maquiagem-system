import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'
import { NOVA } from './preparar.mjs'

test('conta nova já tem formas de pagamento e mostra por onde começar', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page, NOVA)

  const aviso = page.getByRole('link', { name: /Comece pelos seus serviços/ })
  await expect(aviso).toBeVisible()
  await semProblemasGraves(page)

  await page.getByRole('button', { name: 'Novo agendamento' }).first().click()
  const folha = page.getByRole('dialog')
  for (const forma of ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito']) {
    await expect(folha.getByRole('button', { name: forma, exact: true })).toBeVisible()
  }
  await page.keyboard.press('Escape')

  // Com um serviço cadastrado, o aviso some
  await aviso.click()
  await page.getByRole('button', { name: /Novo serviço/ }).click()
  const servico = page.getByRole('dialog')
  await servico.getByLabel('Nome').fill('Serviço de teste')
  await servico.getByLabel(/Preço/).fill('100')
  await servico.getByRole('button', { name: /^Salvar/ }).click()
  await expect(servico).toBeHidden()
  await page.getByRole('link', { name: 'Hoje' }).first().click()
  await expect(page.getByRole('main').getByText(NOVA.tenantName)).toBeVisible()
  await expect(page.getByRole('link', { name: /Comece pelos seus serviços/ })).toBeHidden()
  conferir()
})
