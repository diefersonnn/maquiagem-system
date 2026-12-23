import { expect, test } from '@playwright/test'
import { semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

test('Entrar diz em qual campo falta algo, e não diz qual dado está errado', async ({ page }) => {
  await page.goto('/login')
  const email = page.getByLabel('E-mail')
  const senha = page.getByLabel('Senha', { exact: true })
  const entrar = page.getByRole('button', { name: 'Entrar', exact: true })

  await entrar.click()
  await expect(email).toBeFocused()
  await expect(email).toHaveAccessibleDescription('Informe o seu e-mail')
  await expect(senha).toHaveAccessibleDescription('Informe a sua senha')
  await semProblemasGraves(page)

  await email.fill('ninguem@exemplo.test')
  await expect(page.getByText('Informe o seu e-mail')).toBeHidden()
  await entrar.click()
  await expect(senha).toBeFocused()

  await senha.fill('senha-errada')
  await entrar.click()
  await expect(page.getByRole('alert').filter({ hasText: 'E-mail ou senha incorretos' })).toBeVisible()

  await email.fill('')
  await page.getByRole('button', { name: 'Esqueci minha senha' }).click()
  await expect(email).toBeFocused()
  await expect(email).toHaveAccessibleDescription('Informe o seu e-mail para receber o link')
})

test('Criar conta mostra tudo que falta e leva ao primeiro campo', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await page.goto('/cadastro')
  const criar = page.getByRole('button', { name: 'Criar conta' })
  const nome = page.getByLabel('Seu nome')

  await criar.click()
  await expect(nome).toBeFocused()
  await expect(nome).toBeInViewport()
  await expect(nome).toHaveAccessibleDescription('Informe o seu nome')
  await expect(page.getByRole('group', { name: 'Tipo do negócio' })).toHaveAccessibleDescription('Escolha o tipo do negócio')
  await expect(page.getByLabel('Senha', { exact: true })).toHaveAccessibleDescription('A senha precisa ter pelo menos 8 caracteres')
  await semProblemasGraves(page)

  await nome.fill('Profissional Exemplo')
  await expect(page.getByText('Informe o seu nome')).toBeHidden()
  await page.getByLabel('WhatsApp').fill('00900000000')
  await page.getByLabel('Nome do negócio').fill('Estúdio Exemplo')
  await criar.click()
  await expect(page.getByRole('button', { name: 'Maquiagem' })).toBeFocused()
  conferir()
})
