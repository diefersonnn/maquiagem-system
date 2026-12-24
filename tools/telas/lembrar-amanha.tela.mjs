import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

/** Amanhã, no formato do campo de data (aaaa-mm-dd), no fuso do app. */
function amanha() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
}

test('Hoje lembra as clientes de amanhã uma de cada vez', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)

  // Um atendimento para amanhã, ainda sem confirmar
  await page.getByRole('button', { name: 'Novo agendamento' }).click()
  const folha = page.getByRole('dialog')
  await folha.getByLabel('Buscar cliente').fill('Exemplo Um')
  await folha.getByRole('button', { name: /Cliente Exemplo Um/ }).first().click()
  await folha.getByRole('button', { name: /Noiva \(exemplo\)/ }).click()
  await folha.getByRole('button', { name: 'Outro dia' }).click()
  await folha.getByLabel('Dia').fill(amanha())
  await folha.getByLabel('Outro horário').fill('09:30')
  await folha.getByRole('button', { name: /^Agendar/ }).click()
  await expect(folha).toBeHidden()

  const cartao = page.getByRole('button', { name: /Lembrar as clientes de amanhã/ })
  await expect(cartao).toBeVisible()
  await cartao.click()

  const lembrar = page.getByRole('dialog', { name: /Lembrar amanhã/ })
  await expect(lembrar.getByText('Cliente Exemplo Um')).toBeVisible()
  await expect(lembrar.getByText('09:30', { exact: true })).toBeVisible()
  await expect(lembrar.getByRole('link', { name: 'Mandar lembrete' })).toHaveAttribute('href', /wa\.me\/.*amanh%C3%A3/)
  await semProblemasGraves(page)
  await expect(page.getByText(/^Agendado:/)).toBeHidden({ timeout: 15_000 })
  if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/lembrar-amanha.png` })

  // Confirmou: sai da fila, e a fila termina
  await lembrar.getByRole('button', { name: 'Confirmou' }).click()
  await expect(lembrar.getByText('Pronto, todas lembradas')).toBeVisible()
  if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/lembrar-amanha-pronto.png` })
  await lembrar.getByRole('button', { name: 'Fechar' }).first().click()
  await expect(cartao).toBeHidden()
  conferir()
})
