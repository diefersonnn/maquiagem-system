import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

/** Daqui a 5 dias, no formato do campo de data (aaaa-mm-dd), no fuso do app. */
function emCincoDias() {
  const d = new Date()
  d.setDate(d.getDate() + 5)
  return d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
}

test('Agendar mostra o que falta ao lado do campo e leva até ele', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.getByRole('button', { name: 'Novo agendamento' }).click()
  const folha = page.getByRole('dialog')
  const agendar = folha.getByRole('button', { name: /^Agendar/ })

  // Com a tela lá embaixo, falta a cliente: o campo volta à vista, com foco e com o erro
  await folha.getByRole('button', { name: 'Adicionar observação' }).scrollIntoViewIfNeeded()
  await agendar.click()
  const busca = folha.getByLabel('Buscar cliente')
  await expect(busca).toBeFocused()
  await expect(busca).toBeInViewport()
  await expect(busca).toHaveAccessibleDescription('Escolha quem vai receber o atendimento')
  await semProblemasGraves(page)

  // Resolver um campo tira só o erro dele, e o próximo toque leva ao seguinte
  await busca.fill('Exemplo Um')
  await folha.getByRole('button', { name: /Cliente Exemplo Um/ }).first().click()
  await expect(folha.getByText('Escolha quem vai receber o atendimento')).toBeHidden()
  await expect(folha.getByRole('group', { name: 'Serviço' })).toHaveAccessibleDescription('Escolha o serviço')
  await folha.getByRole('button', { name: /Noiva \(exemplo\)/ }).click()
  await agendar.click()
  const horario = folha.getByLabel('Outro horário')
  await expect(horario).toBeFocused()
  await expect(horario).toBeInViewport()
  await expect(horario).toHaveAccessibleDescription('Escolha o horário')
  conferir()
})

test('agenda um atendimento e ele aparece no perfil da cliente', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)

  await page.getByRole('button', { name: 'Novo agendamento' }).click()
  const folha = page.getByRole('dialog')
  await expect(folha.getByText('Novo agendamento')).toBeVisible()
  await semProblemasGraves(page)

  await folha.getByLabel('Buscar cliente').fill('Exemplo Um')
  await folha.getByRole('button', { name: /Cliente Exemplo Um/ }).first().click()
  await folha.getByRole('button', { name: /Noiva \(exemplo\)/ }).click()
  await folha.getByRole('button', { name: 'Outro dia' }).click()
  await folha.getByLabel('Dia').fill(emCincoDias())
  await folha.getByLabel('Outro horário').fill('10:00')
  await folha.getByRole('button', { name: /^Agendar/ }).click()
  await expect(folha).toBeHidden()

  await page.getByRole('link', { name: 'Clientes' }).click()
  await page.getByLabel(/Buscar/).fill('Exemplo Um')
  await page.getByText('Cliente Exemplo Um').first().click()
  await expect(page.getByText(/Noiva \(exemplo\)/).first()).toBeVisible()
  conferir()
})
