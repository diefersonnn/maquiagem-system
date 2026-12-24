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

  // Sem serviço, cria ali mesmo e ele já fica marcado, com o preço no valor
  await folha.getByRole('button', { name: 'Novo serviço' }).click()
  await folha.getByLabel('Nome', { exact: true }).fill('Serviço de teste')
  await folha.getByLabel('Preço', { exact: true }).fill('100')
  await folha.getByLabel('Duração (min)').fill('60')
  await semProblemasGraves(page)
  await folha.getByRole('button', { name: 'Criar e marcar' }).click()
  await expect(folha.getByRole('button', { name: /Serviço de teste/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(folha.locator('input[inputmode="decimal"]').first()).toHaveValue('100')

  // Nome repetido: oferece usar o que já existe
  await folha.getByRole('button', { name: 'Novo serviço' }).click()
  await folha.getByLabel('Nome', { exact: true }).fill('serviço  de TESTE')
  await expect(folha.getByText('Já existe o serviço Serviço de teste.')).toBeVisible()
  await expect(folha.getByRole('button', { name: 'Criar e marcar' })).toBeDisabled()
  await folha.getByRole('button', { name: 'Voltar' }).click()
  await page.keyboard.press('Escape')
  const descartar = folha.getByRole('button', { name: 'Descartar' })
  if (await descartar.isVisible().catch(() => false)) await descartar.click()
  await expect(folha).toBeHidden()

  // Com um serviço cadastrado, o aviso some
  await page.goto('/dashboard')
  await expect(page.getByRole('main').getByText(NOVA.tenantName)).toBeVisible()
  await expect(page.getByRole('link', { name: /Comece pelos seus serviços/ })).toBeHidden()
  
  // Sugestões dos serviços mais comuns: toque, preço e pronto
  await page.goto('/settings?tab=servicos')
  const sugestoes = page.getByRole('region', { name: 'Comece pelos mais comuns' })
  await expect(sugestoes).toBeVisible()
  await semProblemasGraves(page)
  await sugestoes.getByRole('button', { name: 'Penteado', exact: true }).click()
  const servico = page.getByRole('dialog')
  await expect(servico.getByLabel('Nome')).toHaveValue('Penteado')
  await servico.getByLabel(/Preço/).fill('90')
  await servico.getByRole('button', { name: /^Salvar/ }).click()
  await expect(servico).toBeHidden()
  await expect(sugestoes.getByRole('button', { name: 'Penteado', exact: true })).toHaveCount(0)
  conferir()
})
