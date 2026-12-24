import { expect, test } from '@playwright/test'
import { entrar, semProblemasGraves } from './ajuda.mjs'
import { CONTA } from './preparar.mjs'

test('nas folhas, o erro fica no campo, marca o campo e leva o foco até ele', async ({ page }) => {
  await entrar(page)
  await page.goto('/financial')
  await page.getByRole('button', { name: /^Nova entrada$/ }).click()
  const folha = page.getByRole('dialog')
  await folha.getByRole('button', { name: 'Salvar' }).click()

  const descricao = folha.getByLabel('Descrição')
  await expect(descricao).toBeFocused()
  await expect(descricao).toHaveAttribute('aria-invalid', 'true')
  await expect(descricao).toHaveAccessibleDescription('Informe a descrição')
  await semProblemasGraves(page)

  // Ao digitar, o erro some; o próximo que falta é o valor
  await descricao.fill('Venda de teste')
  await expect(descricao).toHaveAttribute('aria-invalid', 'false')
  await folha.getByRole('button', { name: 'Salvar' }).click()
  const valor = folha.getByLabel('Valor')
  await expect(valor).toBeFocused()
  await expect(valor).toHaveAccessibleDescription('Informe um valor maior que zero')
})

test('senha errada marca o campo da senha e volta o foco para ele', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(CONTA.email)
  const senha = page.getByLabel('Senha', { exact: true })
  await senha.fill('senha-errada-000')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(senha).toBeFocused()
  await expect(senha).toHaveAttribute('aria-invalid', 'true')
  await expect(senha).toHaveAccessibleDescription('E-mail ou senha incorretos')
})
