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
