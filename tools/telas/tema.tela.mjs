import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

const CLARO = '#f7f2f4'
const ESCURO = '#130a0f'

test('o tema segue o celular até a pessoa escolher', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  // O tema com que a página chega à primeira pintura, antes de o app começar
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => { window.primeiroTema = document.documentElement.classList.contains('dark') })
  })
  const html = page.locator('html')
  const barra = page.locator('meta[name="theme-color"]')

  await page.emulateMedia({ colorScheme: 'dark' })
  await entrar(page)
  await expect(html).toHaveClass(/\bdark\b/)
  await expect(barra).toHaveAttribute('content', ESCURO)
  expect(await page.evaluate(() => window.primeiroTema)).toBe(true)

  // O celular muda com o app aberto: acompanha sem recarregar
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(html).not.toHaveClass(/\bdark\b/)
  await expect(barra).toHaveAttribute('content', CLARO)

  // Escolher Escuro vale mesmo com o celular no claro, e continua depois de recarregar
  await page.goto('/settings?tab=aparencia')
  await expect(page.getByRole('radio', { name: 'Igual ao celular' })).toBeChecked()
  await page.getByRole('radio', { name: /^Escuro/ }).check()
  await expect(html).toHaveClass(/\bdark\b/)
  await semProblemasGraves(page)
  await page.reload()
  await expect(barra).toHaveAttribute('content', ESCURO)
  expect(await page.evaluate(() => window.primeiroTema)).toBe(true)

  // A chave da conta grava a escolha contrária
  await page.getByRole('button', { name: /conta, ajustes e sair/ }).click()
  await page.getByRole('dialog').getByText('Modo escuro').click()
  await page.getByRole('button', { name: 'Fechar' }).click()
  await expect(page.getByRole('radio', { name: 'Claro' })).toBeChecked()
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(html).not.toHaveClass(/\bdark\b/)

  // E dá para voltar a seguir o celular
  await page.getByRole('radio', { name: 'Igual ao celular' }).check()
  await expect(html).toHaveClass(/\bdark\b/)
  conferir()
})
