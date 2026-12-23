import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

/** Daqui a 6 dias (aaaa-mm-dd), no fuso do app. */
function emSeisDias() {
  const d = new Date()
  d.setDate(d.getDate() + 6)
  return d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
}

async function preencher(page, { cliente, servico, hora }) {
  await page.getByRole('button', { name: 'Novo agendamento' }).click()
  const folha = page.getByRole('dialog')
  await folha.getByLabel('Buscar cliente').fill(cliente)
  await folha.getByRole('button', { name: new RegExp(cliente) }).first().click()
  await folha.getByRole('button', { name: servico }).click()
  await folha.getByRole('button', { name: 'Outro dia' }).click()
  await folha.getByLabel('Dia').fill(emSeisDias())
  await folha.getByLabel('Outro horário').fill(hora)
  return folha
}

test('serviço com duração ocupa a agenda até o fim', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)

  await page.goto('/settings?tab=servicos')
  await page.getByText('Noiva (exemplo)').click()
  await page.getByLabel('Duração').fill('180')
  await expect(page.getByText('min · 3 h')).toBeVisible()
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('3 h', { exact: true })).toBeVisible()

  await page.goto('/dashboard')
  const primeira = await preencher(page, { cliente: 'Cliente Exemplo Um', servico: /Noiva \(exemplo\)/, hora: '10:00' })
  await primeira.getByRole('button', { name: /^Agendar/ }).click()
  await expect(primeira).toBeHidden()

  // 12h ainda está dentro da noiva (10h às 13h): avisa antes de tocar em Agendar
  const segunda = await preencher(page, { cliente: 'Cliente Exemplo Dois', servico: /Maquiagem social/, hora: '12:00' })
  await expect(segunda.getByText('12:00 está ocupado neste dia. Cliente Exemplo Um já está das 10:00 às 13:00.')).toBeVisible()
  await expect(segunda.getByRole('button', { name: 'Agendar mesmo assim' })).toBeVisible()
  await semProblemasGraves(page)

  // 09:30 está livre, mas não termina antes da noiva
  await segunda.getByLabel('Outro horário').fill('09:30')
  await expect(segunda.getByText('Não cabe às 09:30 neste dia. Cliente Exemplo Um já está das 10:00 às 13:00.')).toBeVisible()

  // Trocar o dia com o mesmo horário tira o aviso, e voltar traz de novo
  await segunda.getByRole('button', { name: 'Amanhã' }).click()
  await expect(segunda.getByText(/já está das/)).toBeHidden()
  await segunda.getByRole('button', { name: 'Outro dia' }).click()
  await segunda.getByLabel('Dia').fill(emSeisDias())
  await expect(segunda.getByText(/já está das 10:00/)).toBeVisible()
  await segunda.getByLabel('Outro horário').fill('13:00')
  await expect(segunda.getByText(/já está das/)).toBeHidden()
  await segunda.getByRole('button', { name: /^Agendar/ }).click()
  await expect(segunda).toBeHidden()
  conferir()
})
