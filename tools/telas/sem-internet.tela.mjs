import { expect, test } from '@playwright/test'
import { entrar } from './ajuda.mjs'
import { CONTA } from './preparar.mjs'

// O modo sem internet: o service worker guarda as páginas e o Firebase guarda os dados no aparelho
test('sem internet, o app abre de novo com os dados do aparelho', async ({ page, context }) => {
  await entrar(page)
  await expect(page.getByText('Cliente Exemplo Dois').first()).toBeVisible()
  // Espera o service worker guardar as telas de início. Ele só cuida dos arquivos do build a partir da
  // visita seguinte, como no celular: abre de novo com internet antes de desligar
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    for (let i = 0; i < 50 && !(await caches.match('/dashboard')); i++) await new Promise(r => setTimeout(r, 200))
  })
  await page.reload()
  await expect(page.getByText('Cliente Exemplo Dois').first()).toBeVisible()
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

  await context.setOffline(true)
  // Sem rede, o Firebase avisa no console que não alcança o banco: só erro do próprio app conta
  const erros = []
  page.on('pageerror', e => erros.push(e.message))
  await page.reload()
  await expect(page.getByRole('heading', { name: new RegExp(CONTA.name) })).toBeVisible()
  await expect(page.getByText('Cliente Exemplo Dois').first()).toBeVisible()

  // Outra tela que a pessoa ainda não abriu nesta visita também abre
  await page.goto('/clients')
  await expect(page.getByText('Cliente Exemplo Um').first()).toBeVisible()
  await context.setOffline(false)
  expect(erros, erros.join('\n')).toEqual([])
})
