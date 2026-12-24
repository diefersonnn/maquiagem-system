import { expect, test } from '@playwright/test'
import { entrar } from './ajuda.mjs'

// Letra do navegador em 200% (o mesmo que a pessoa escolher "muito grande"): o texto cresce, e a tela não fica mais larga que o celular
const TELAS = ['/dashboard', '/schedule', '/clients', '/financial', '/inventory', '/reports', '/close-day', '/settings', '/settings?tab=agenda', '/settings?tab=mensagens', '/settings?tab=backup']

test('com a letra em 200%, o texto cresce e nenhuma tela passa de 360 px', async ({ page }) => {
  test.setTimeout(120_000)
  await entrar(page)
  for (const tela of TELAS) {
    await page.goto(tela)
    await page.getByRole('heading', { level: 1 }).first().waitFor()
    const antes = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('main p') ?? document.body).fontSize))
    await page.evaluate(() => document.documentElement.style.setProperty('font-size', '200%', 'important'))
    await page.waitForTimeout(300)
    const { largura, letra } = await page.evaluate(() => ({
      largura: document.scrollingElement.scrollWidth,
      letra: parseFloat(getComputedStyle(document.querySelector('main p') ?? document.body).fontSize),
    }))
    expect(letra / antes, tela).toBeGreaterThan(1.8)
    expect(largura, tela).toBeLessThanOrEqual(360)
  }
})
