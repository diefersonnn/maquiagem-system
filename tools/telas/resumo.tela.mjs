import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

test('Resumo sem problemas graves de acessibilidade, e o mês com o nome da tela', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.goto('/reports')
  const janeiro = page.getByRole('button', { name: 'Jan', exact: true })
  await expect(janeiro).toBeVisible()
  await semProblemasGraves(page)
  await janeiro.click()
  await expect(janeiro).toHaveAttribute('aria-pressed', 'true')
  conferir()
})

test('Resumo abre no mês da tela, e as colunas batem com as do ano todo', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.goto('/financial')
  await page.getByRole('tab', { name: 'Resumo', exact: true }).click()
  const mes = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'][new Date().getMonth()]
  await expect(page.getByRole('button', { name: mes, exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(/tab=resumo&mes=\d{4}-\d{2}/)

  const tabela = async () => {
    await page.getByText('Ver como tabela').click()
    const linhas = await page.locator('table tbody tr').allInnerTexts()
    await page.getByText('Ver como tabela').click()
    return linhas
  }
  const doMes = await tabela()
  await page.getByRole('button', { name: 'Ano todo' }).click()
  await expect(page.getByRole('button', { name: 'Ano todo' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(tabela).toEqual(doMes)
  expect(doMes.some(l => !/0,00\s+0,00\s+0,00$/.test(l.trim()))).toBe(true)
  conferir()
})
