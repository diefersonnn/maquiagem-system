import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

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

test('serviço de nome comprido mostra o preço inteiro, e a folha não rola de lado', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  const nome = 'Pacote de madrinha com prova, penteado, cílios e retoque local'
  await entrar(page)
  await page.goto('/settings?tab=servicos')
  await page.getByRole('button', { name: 'Novo serviço' }).click()
  await page.getByLabel('Nome').fill(nome)
  await page.getByLabel('Preço').fill('1250,50')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'Novo agendamento' }).click()
  const folha = page.getByRole('dialog')
  const servico = folha.getByRole('button', { name: nome })
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 740 })
    await servico.click()
    await expect(servico).toHaveAttribute('aria-pressed', 'true')
    const preco = servico.getByText(/1\.250,50/)
    await expect(preco).toBeInViewport({ ratio: 1 })
    const sobra = await folha.evaluate(el => Math.max(...[el, ...el.querySelectorAll(':scope > div')].map(x => x.scrollWidth - x.clientWidth)))
    expect(sobra).toBe(0)
    await semProblemasGraves(page)
    await servico.click()
    await expect(servico).toHaveAttribute('aria-pressed', 'false')
  }

  // Os atalhos trazem a inicial do sobrenome, e o nome inteiro para o leitor de tela
  await expect(folha.getByText('Recentes')).toBeVisible()
  await expect(folha.getByRole('button', { name: 'Cliente Exemplo Um' })).toBeVisible()
  conferir()
})
