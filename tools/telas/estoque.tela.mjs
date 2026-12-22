import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

test('compra com unidades: estoque, Usei 1 e aviso na tela Hoje', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.goto('/financial?tab=compras')
  await page.getByRole('button', { name: 'Nova', exact: true }).click()
  const folha = page.getByRole('dialog')
  await folha.getByLabel('Produto').fill('Demaquilante de teste')
  await folha.getByLabel('Valor').fill('30')
  await folha.getByLabel('Unidades').fill('2')
  await folha.getByLabel('Avisar com').fill('1')
  await folha.getByRole('button', { name: 'Salvar' }).click()
  await expect(folha).toBeHidden()

  const estoque = page.getByRole('region', { name: 'Estoque' })
  await expect(estoque.getByText('2 unidades')).toBeVisible()
  await estoque.getByRole('button', { name: 'Usei 1 de Demaquilante de teste' }).click()
  await expect(estoque.getByText('1 unidade · acabando')).toBeVisible()
  await page.getByRole('button', { name: 'Fechar aviso' }).first().click()
  await semProblemasGraves(page)

  await page.goto('/dashboard')
  await expect(page.getByRole('link', { name: /Produto acabando.*Demaquilante de teste \(1\)/ })).toBeVisible()
  conferir()
})
