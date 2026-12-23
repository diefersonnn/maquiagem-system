import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole } from './ajuda.mjs'

test('tocar no texto ao lado da chave também liga e desliga', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)

  await page.goto('/schedule')
  await page.getByRole('button', { name: 'Bloquear horário' }).click()
  const folha = page.getByRole('dialog')
  const diaTodo = folha.getByRole('switch', { name: 'Dia todo' })
  await expect(diaTodo).toHaveAttribute('aria-checked', 'false')
  await folha.getByText('Folga, viagem, feriado').click()
  await expect(diaTodo).toHaveAttribute('aria-checked', 'true')
  await expect(folha.getByLabel('Começo do bloqueio')).toBeHidden()
  await page.keyboard.press('Escape')

  await page.goto('/settings?tab=agenda')
  const domingo = page.getByRole('switch', { name: 'Atende domingo' })
  const antes = await domingo.getAttribute('aria-checked')
  await page.locator('label', { hasText: 'Domingo' }).click()
  await expect(domingo).not.toHaveAttribute('aria-checked', antes)
  conferir()
})
