import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole } from './ajuda.mjs'

async function abrirCliente(page, nome) {
  await page.getByRole('link', { name: 'Clientes' }).click()
  await page.getByLabel(/Buscar/).fill(nome)
  await page.getByText(nome).first().click()
  await page.waitForURL('**/cliente**')
}

test('alergia só salva com a autorização marcada, e a data fica', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await abrirCliente(page, 'Cliente Exemplo Um')

  await page.getByRole('button', { name: 'Editar' }).first().click()
  const folha = page.getByRole('dialog')
  await expect(folha.getByLabel('Alergias')).toHaveValue('Látex')
  const autorizou = folha.getByRole('checkbox', { name: /autorizou anotar/ })
  await expect(autorizou).not.toBeChecked()

  await folha.getByRole('button', { name: /Salvar/ }).click()
  await expect(folha.getByText(/Marque que a cliente autorizou/)).toBeVisible()

  await autorizou.check()
  await folha.getByRole('button', { name: /Salvar/ }).click()
  await expect(folha).toBeHidden()

  await page.getByRole('button', { name: 'Editar' }).first().click()
  await expect(page.getByRole('dialog').getByRole('checkbox', { name: /autorizou anotar/ })).toBeChecked()
  await expect(page.getByRole('dialog').getByText(/^Desde \d{2}\/\d{2}\/\d{4}$/)).toBeVisible()
  conferir()
})
