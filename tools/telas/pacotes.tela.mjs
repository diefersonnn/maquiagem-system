import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

function emDoisDias() {
  const d = new Date()
  d.setDate(d.getDate() + 2)
  return d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
}

test('vende um pacote, agenda uma sessão por ele e o perfil conta as sessões', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)

  await page.getByRole('link', { name: 'Clientes' }).click()
  await page.getByLabel(/Buscar/).fill('Exemplo Um')
  await page.getByText('Cliente Exemplo Um').first().click()

  await page.getByRole('button', { name: 'Vender' }).click()
  const venda = page.getByRole('dialog', { name: /Vender pacote/ })
  await venda.getByRole('button', { name: /Noiva \(exemplo\)/ }).click()
  await venda.getByRole('button', { name: '5', exact: true }).click()
  await venda.getByLabel('Valor do pacote').fill('900')
  await semProblemasGraves(page)
  if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/pacote-venda.png` })
  await venda.getByRole('button', { name: /^Vender/ }).click()
  await expect(page.getByText(/Pacote vendido: R\$\s900 no Caixa/)).toBeVisible()
  await expect(page.getByText('5x Noiva (exemplo)')).toBeVisible()
  await expect(page.getByText('0 de 5 feitas')).toBeVisible()

  // Agenda pelo pacote: o valor vira zero
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'Novo agendamento' }).click()
  const folha = page.getByRole('dialog')
  await folha.getByLabel('Buscar cliente').fill('Exemplo Um')
  await folha.getByRole('button', { name: /Cliente Exemplo Um/ }).first().click()
  await folha.getByRole('button', { name: /Noiva \(exemplo\)/ }).click()
  await folha.getByRole('button', { name: 'Usar o pacote · 1ª de 5' }).click()
  await expect(folha.getByLabel('Valor em reais')).toHaveValue(/^0/)
  await folha.getByRole('button', { name: 'Outro dia' }).click()
  await folha.getByLabel('Dia').fill(emDoisDias())
  await folha.getByLabel('Outro horário').fill('11:00')
  await folha.getByRole('button', { name: /^Agendar/ }).click()
  await expect(folha).toBeHidden()

  await page.getByRole('button', { name: /11:00.*Cliente Exemplo Um/ }).first().click()
  await expect(page.getByText(/1ª de 5 · faltam 5/)).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('link', { name: 'Clientes' }).click()
  await page.getByLabel(/Buscar/).fill('Exemplo Um')
  await page.getByText('Cliente Exemplo Um').first().click()
  await expect(page.getByText('0 de 5 feitas · 1 marcada')).toBeVisible()
  await expect(page.getByRole('button', { name: /Apagar pacote/ })).toBeHidden()
  await expect(page.getByText(/^Agendado:/)).toBeHidden({ timeout: 15_000 })
  await page.getByText('0 de 5 feitas · 1 marcada').evaluate(el => el.scrollIntoView({ block: 'center' }))
  if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/pacote-perfil.png` })
  conferir()
})
