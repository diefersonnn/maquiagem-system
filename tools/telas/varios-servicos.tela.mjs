import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole } from './ajuda.mjs'

function emSeteDias() {
  const d = new Date()
  d.setDate(d.getDate() + 7)
  return d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
}

test('agenda dois serviços juntos: soma o valor e mostra os dois nomes', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.getByRole('button', { name: 'Novo agendamento' }).click()
  const folha = page.getByRole('dialog')
  await folha.getByLabel('Buscar cliente').fill('Cliente Exemplo Um')
  await folha.getByRole('button', { name: /Cliente Exemplo Um/ }).first().click()
  await folha.getByRole('button', { name: /Maquiagem social/ }).click()
  await folha.getByRole('button', { name: /Noiva \(exemplo\)/ }).click()
  await expect(folha.getByText(/^2 serviços · R\$\s830,50/)).toBeVisible()
  await expect(folha.getByLabel('Valor em reais')).toHaveValue('830,50')
  await folha.getByRole('button', { name: 'Outro dia' }).click()
  await folha.getByLabel('Dia').fill(emSeteDias())
  await folha.getByLabel('Outro horário').fill('15:00')
  await folha.getByRole('button', { name: /^Agendar/ }).click()
  await expect(folha).toBeHidden()

  await page.getByRole('link', { name: 'Clientes' }).click()
  await page.getByLabel(/Buscar/).fill('Exemplo Um')
  await page.getByText('Cliente Exemplo Um').first().click()
  await expect(page.getByText('Maquiagem social (exemplo) + Noiva (exemplo)').first()).toBeVisible()
  conferir()
})
