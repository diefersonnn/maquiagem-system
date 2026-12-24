import { expect, test } from '@playwright/test'
import { entrar, semProblemasGraves } from './ajuda.mjs'

test('Sem internet: faixa fixa, resposta na hora e conta do que espera', async ({ page, context }) => {
  const agora = new Date()
  agora.setHours(17, 0, 0, 0)
  await page.clock.setFixedTime(agora)
  await entrar(page)

  const faixa = page.getByText(/^Sem internet/)
  await expect(faixa).toHaveCount(0)
  await context.setOffline(true)
  await expect(page.getByText('Sem internet. Pode continuar: o que você salvar fica no aparelho.')).toBeVisible()
  await semProblemasGraves(page)

  // Salvar sem rede responde já, sem os 6 s parados em "Salvando…"
  const cartao = page.getByRole('region', { name: 'Próximo atendimento' })
  const antes = Date.now()
  await cartao.getByRole('button', { name: 'Feito' }).click()
  await expect(page.getByText(/ficou salvo no aparelho/)).toBeVisible({ timeout: 3000 })
  expect(Date.now() - antes).toBeLessThan(3000)
  await expect(page.getByText('Sem internet · 1 alteração esperando para ir à nuvem')).toBeVisible()

  // A conexão volta: a alteração sobe e a faixa some
  await context.setOffline(false)
  await expect(faixa).toHaveCount(0)
})
