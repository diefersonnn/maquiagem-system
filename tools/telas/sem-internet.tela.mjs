import { expect, test } from '@playwright/test'
import { entrar, semProblemasGraves } from './ajuda.mjs'

test('Sem internet: faixa fixa, resposta na hora e conta do que espera', async ({ page, context }) => {
  await entrar(page)
  // Abre a ficha com internet: sem ela, o navegador não baixa a tela nova (nos testes não há service worker)
  await page.getByRole('link', { name: 'Clientes' }).click()
  await page.getByLabel(/Buscar/).fill('Cliente Exemplo Um')
  await page.getByText('Cliente Exemplo Um').first().click()
  await page.waitForURL('**/cliente**')

  const faixa = page.getByText(/^Sem internet/)
  await expect(faixa).toHaveCount(0)
  await context.setOffline(true)
  await expect(page.getByText('Sem internet. Pode continuar: o que você salvar fica no aparelho.')).toBeVisible()
  await semProblemasGraves(page)

  // Salvar sem rede responde já, sem os 6 s parados em "Salvando…"
  await page.getByRole('button', { name: 'Editar' }).click()
  const folha = page.getByRole('dialog')
  await folha.getByLabel('Preferências').fill(`Teste sem internet ${Date.now()}`)
  const antes = Date.now()
  await folha.getByRole('button', { name: /Salvar/ }).click()
  await expect(page.getByText(/ficou salvo no aparelho/)).toBeVisible({ timeout: 3000 })
  expect(Date.now() - antes).toBeLessThan(3000)
  await expect(page.getByText('Sem internet · 1 alteração esperando para ir à nuvem')).toBeVisible()

  // A conexão volta: a alteração sobe e a faixa some
  await context.setOffline(false)
  await expect(faixa).toHaveCount(0)
})
