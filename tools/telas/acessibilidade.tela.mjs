import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { entrar, semProblemasGraves } from './ajuda.mjs'

test('títulos em ordem no Caixa, no Resumo e nos painéis de Ajustes', async ({ page }) => {
  await entrar(page)
  const paineis = ['servicos', 'pagamentos', 'agenda', 'importar', 'mensagens', 'perfil', 'suporte', 'backup', 'aparencia']
  for (const tela of ['/financial', '/reports', ...paineis.map(p => `/settings?tab=${p}`)]) {
    await page.goto(tela)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByText(/Carregando|Abrindo/)).toHaveCount(0)
    const { violations } = await new AxeBuilder({ page }).withRules(['heading-order']).analyze()
    expect(violations, `Título fora de ordem em ${tela}`).toEqual([])
    await semProblemasGraves(page)
  }
})

test('no computador, o primeiro Tab leva direto ao conteúdo', async ({ page }) => {
  await entrar(page)
  await page.setViewportSize({ width: 1366, height: 860 })
  await page.goto('/schedule')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.keyboard.press('Tab')
  const atalho = page.getByRole('link', { name: 'Pular para o conteúdo' })
  await expect(atalho).toBeFocused()
  await expect(atalho).toBeInViewport()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  // O foco já está dentro da tela, e não no menu
  expect(await page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true)
})
