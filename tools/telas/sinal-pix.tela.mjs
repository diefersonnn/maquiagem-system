import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

/** Daqui a 3 dias, no formato do campo de data (aaaa-mm-dd), no fuso do app. */
function emTresDias() {
  const d = new Date()
  d.setDate(d.getDate() + 3)
  return d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
}

test('pede o sinal por Pix com a chave de Ajustes e registra quando chega', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)

  // Ajustes › Pix para o sinal
  await page.goto('/settings?tab=pix')
  await page.getByLabel('Chave Pix').fill('(11) 98765-4321')
  await expect(page.getByText('Celular: +5511987654321')).toBeVisible()
  await page.getByLabel('Nome de quem recebe').fill('Profissional Exemplo')
  await page.getByLabel('Cidade').fill('São Paulo')
  await semProblemasGraves(page)
  if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/pix-ajustes.png` })
  await page.getByRole('button', { name: 'Salvar chave Pix' }).click()
  await expect(page.getByText('Chave Pix salva')).toBeVisible()

  // Um atendimento daqui a 3 dias
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'Novo agendamento' }).click()
  const folha = page.getByRole('dialog')
  await folha.getByLabel('Buscar cliente').fill('Exemplo Um')
  await folha.getByRole('button', { name: /Cliente Exemplo Um/ }).first().click()
  await folha.getByRole('button', { name: /Noiva \(exemplo\)/ }).click()
  await folha.getByRole('button', { name: 'Outro dia' }).click()
  await folha.getByLabel('Dia').fill(emTresDias())
  await folha.getByLabel('Outro horário').fill('15:00')
  await folha.getByRole('button', { name: /^Agendar/ }).click()
  await expect(folha).toBeHidden()

  await page.getByRole('button', { name: /15:00.*Cliente Exemplo Um/ }).first().click()
  await page.getByRole('button', { name: 'Pedir sinal por Pix' }).click()
  const pix = page.getByRole('dialog', { name: /Pedir sinal por Pix/ })
  await expect(pix.getByLabel('Valor do sinal')).toHaveValue(/\d/)
  await pix.getByLabel('Valor do sinal').fill('50')
  await expect(pix.getByText(/000201.*br\.gov\.bcb\.pix.*\+5511987654321/)).toBeVisible()
  await expect(pix.getByRole('link', { name: 'Mandar no WhatsApp' })).toHaveAttribute('href', /wa\.me\/.*R%24%C2%A050\..*000201/)
  await semProblemasGraves(page)
  await expect(page.getByText(/^Agendado:/)).toBeHidden({ timeout: 15_000 })
  if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/pix-sinal.png` })

  await pix.getByRole('button', { name: 'Recebi o sinal' }).click()
  await expect(page.getByText(/Sinal de R\$\s50 no Caixa/)).toBeVisible()
  await expect(page.getByText(/R\$\s50 pago/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pedir sinal por Pix' })).toBeHidden()
  conferir()
})
