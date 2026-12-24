import { expect, test } from '@playwright/test'
import { entrar, semProblemasGraves } from './ajuda.mjs'
import { CONTA } from './preparar.mjs'

// O modo sem internet: o service worker guarda as páginas e o Firebase guarda os dados no aparelho
test('sem internet, o app abre de novo com os dados do aparelho', async ({ page, context }) => {
  await entrar(page)
  await expect(page.getByText('Cliente Exemplo Dois').first()).toBeVisible()
  // Espera o service worker instalar: ele guarda as telas de início e os arquivos do build delas.
  // Sem abrir o app de novo com internet: quem abre uma vez só e fica sem rede também precisa conseguir
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    for (let i = 0; i < 50 && !(await caches.match('/dashboard')); i++) await new Promise(r => setTimeout(r, 200))
  })

  // E espera a primeira leitura completa das clientes chegar do servidor (fica anotada no aparelho)
  await page.waitForFunction(() => Object.keys(localStorage).some(k => k.includes(':clientes-sync:')))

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

test('Sem internet: faixa fixa, resposta na hora e conta do que espera', async ({ page, context }) => {
  await entrar(page)
  // Abre a ficha com internet: sem ela, o navegador não baixa a tela nova (nos testes não há service worker)
  await page.getByRole('link', { name: 'Clientes' }).click()
  await page.getByLabel(/Buscar/).fill('Cliente Exemplo Um')
  await page.getByText('Cliente Exemplo Um').first().click()
  await page.waitForURL('**/cliente**')

  // Só a faixa (o aviso "Sem internet agora: ficou salvo…" fica na tela mais tempo e não conta)
  const faixa = page.getByText(/^Sem internet( ·|\. Pode)/)
  await expect(faixa).toHaveCount(0)
  await context.setOffline(true)
  await expect(page.getByText('Sem internet. Pode continuar: o que você salvar fica no aparelho.')).toBeVisible()
  await semProblemasGraves(page)

  // Salvar sem rede responde já, sem os 6 s parados em "Salvando…"
  await page.getByRole('button', { name: 'Editar' }).click()
  const folha = page.getByRole('dialog')
  await folha.getByLabel('Preferências').fill(`Teste sem internet ${Date.now()}`)
  // A cliente de exemplo tem alergia: sem a autorização marcada, a folha não salva (depende da ordem dos testes)
  const autorizou = folha.getByLabel('A pessoa autorizou anotar')
  if (!(await autorizou.isChecked())) await autorizou.check()
  const antes = Date.now()
  await folha.getByRole('button', { name: /Salvar/ }).click()
  await expect(page.getByText(/ficou salvo no aparelho/)).toBeVisible({ timeout: 3000 })
  expect(Date.now() - antes).toBeLessThan(3000)
  await expect(page.getByText('Sem internet · 1 alteração esperando para ir à nuvem')).toBeVisible()

  // A conexão volta: a alteração sobe e a faixa some
  await context.setOffline(false)
  await expect(faixa).toHaveCount(0)
})
