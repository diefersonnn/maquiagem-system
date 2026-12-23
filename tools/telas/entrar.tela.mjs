import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'
import { CONTA } from './preparar.mjs'

test('login sem problemas de acessibilidade graves', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
  await semProblemasGraves(page)
})

test('entra e vê o dia em Hoje', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await expect(page.getByRole('heading', { name: new RegExp(CONTA.name) })).toBeVisible()
  await expect(page.getByText('Cliente Exemplo Dois').first()).toBeVisible()
  await expect(page.getByText('1 de ontem sem desfecho')).toBeVisible()
  await semProblemasGraves(page)
  conferir()
})

test('em Hoje, o próximo atendimento aparece inteiro sem rolar', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  // O próximo do espaço de exemplo é às 19:00: a hora fixa evita o teste mudar de resultado à noite
  const agora = new Date()
  agora.setHours(17, 0, 0, 0)
  await page.clock.setFixedTime(agora)
  await page.setViewportSize({ width: 360, height: 780 })
  await entrar(page)

  const cartao = page.getByRole('region', { name: 'Próximo atendimento' })
  await expect(cartao).toContainText('Próximo · em 2 h')
  await expect(cartao).toContainText('Cliente Exemplo Dois')
  const feito = await cartao.getByRole('button', { name: 'Feito' }).boundingBox()
  const barra = await page.getByRole('navigation', { name: 'Navegação principal' }).last().boundingBox()
  // Folga para um nome de duas linhas, o sinal e a alergia
  expect(feito.y + feito.height).toBeLessThan(barra.y - 110)

  // O aviso de outros dias vem depois do cartão
  const aviso = await page.getByRole('link', { name: '1 de ontem sem desfecho' }).boundingBox()
  expect(aviso.y).toBeGreaterThan(feito.y)
  await semProblemasGraves(page)
  conferir()
})

test('senha errada mostra o motivo', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(CONTA.email)
  await page.getByLabel('Senha', { exact: true }).fill('senha-errada-000')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByText('E-mail ou senha incorretos')).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
})
