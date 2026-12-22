import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

test('etiqueta no cadastro filtra a lista e monta a mensagem do grupo', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.getByRole('link', { name: 'Clientes' }).click()
  await page.getByLabel(/Buscar/).fill('Cliente Exemplo Dois')
  await page.getByText('Cliente Exemplo Dois').first().click()
  await page.waitForURL('**/cliente**')

  await page.getByRole('button', { name: 'Editar' }).first().click()
  const folha = page.getByRole('dialog')
  await folha.getByLabel('Etiquetas').fill('Noiva 2027')
  await folha.getByRole('button', { name: 'Pôr' }).click()
  await expect(folha.getByRole('button', { name: 'Noiva 2027', pressed: true })).toBeVisible()
  await folha.getByRole('button', { name: /Salvar/ }).click()
  await expect(folha).toBeHidden()

  await page.getByRole('link', { name: 'Noiva 2027' }).click()
  await page.waitForURL('**/clients?etiqueta=**')
  await expect(page.getByRole('button', { name: /Noiva 2027 · 1/, pressed: true })).toBeVisible()
  await page.getByLabel(/Mensagem para quem tem/).fill('Oi, {nome}! Tem horário para prova.')
  await expect(page.getByText('Cliente Exemplo Dois')).toBeVisible()
  await expect(page.getByRole('button', { name: /Enviar/ })).toHaveCount(1)
  await page.getByRole('button', { name: 'Fechar aviso' }).click()
  await semProblemasGraves(page)
  conferir()
})
