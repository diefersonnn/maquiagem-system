import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

test('Ajustes em grupos: tudo à vista numa linha, e o endereço antigo continua valendo', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/settings')
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Atendimento', 'Clientes', 'Conta e dados'])

  // Nenhuma descrição quebra em duas linhas em 360 px
  const alturas = await page.getByRole('navigation', { name: 'Seções de Ajustes' }).getByRole('link').evaluateAll(
    links => links.map(l => l.getBoundingClientRect().height),
  )
  expect(alturas.length).toBeGreaterThan(5)
  expect(Math.max(...alturas) - Math.min(...alturas), alturas.join(', ')).toBeLessThan(5)
  await semProblemasGraves(page)

  await page.getByRole('link', { name: /Horário de trabalho/ }).click()
  await expect(page).toHaveURL(/tab=agenda/)
  await expect(page.getByRole('heading', { level: 1, name: 'Horário de trabalho' })).toBeVisible()
  conferir()
})
