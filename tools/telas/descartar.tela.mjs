import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

const PERGUNTA = 'Descartar o que você digitou?'
const fora = page => page.mouse.click(180, 8)

test('sem nada digitado, a folha fecha direto', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.goto('/clients')
  const folha = page.getByRole('dialog')
  const abrir = () => page.getByRole('button', { name: /Cadastrar|Nova cliente|Novo cadastro/ }).first().click()

  for (const fechar of [() => fora(page), () => folha.getByRole('button', { name: 'Fechar' }).click(), () => page.keyboard.press('Escape')]) {
    await abrir()
    await expect(folha).toBeVisible()
    await fechar()
    await expect(folha).toBeHidden()
  }

  // O que já veio preenchido não conta: agendar a partir da ficha, com a cliente escolhida
  await page.getByText('Cliente Exemplo Um').first().click()
  await page.getByRole('button', { name: 'Agendar', exact: true }).first().click()
  await expect(folha.getByText('Cliente Exemplo Um')).toBeVisible()
  await folha.getByRole('button', { name: 'Fechar' }).click()
  await expect(folha).toBeHidden()
  conferir()
})

test('com algo digitado, tocar fora, X e Esc perguntam antes', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.goto('/clients')
  await page.getByRole('button', { name: /Cadastrar|Nova cliente|Novo cadastro/ }).first().click()
  const folha = page.getByRole('dialog')
  const nome = folha.getByLabel('Nome', { exact: true })
  const continuar = folha.getByRole('button', { name: 'Continuar aqui' })
  await nome.fill('Cliente Nova')

  // Tocar fora: pergunta, com o foco em continuar, e o texto fica
  await fora(page)
  await expect(folha.getByText(PERGUNTA)).toBeVisible()
  await expect(continuar).toBeFocused()
  await semProblemasGraves(page)
  await continuar.click()
  await expect(folha.getByText(PERGUNTA)).toBeHidden()
  await expect(nome).toHaveValue('Cliente Nova')

  // Esc: apertar de novo não descarta. Voltar ao campo tira a pergunta
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(folha.getByText(PERGUNTA)).toBeVisible()
  await nome.click()
  await expect(folha.getByText(PERGUNTA)).toBeHidden()

  // Apagar o que digitou volta a fechar direto; com texto, o X pergunta e Descartar fecha
  await folha.getByRole('button', { name: 'Fechar' }).click()
  await folha.getByRole('button', { name: 'Descartar' }).click()
  await expect(folha).toBeHidden()
  await page.getByRole('button', { name: /Cadastrar|Nova cliente|Novo cadastro/ }).first().click()
  await expect(nome).toHaveValue('')
  await nome.fill('x')
  await nome.fill('')
  await page.keyboard.press('Escape')
  await expect(folha).toBeHidden()

  // O cadastro rápido, dentro do agendamento, também conta
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'Novo agendamento' }).click()
  await folha.getByRole('button', { name: 'Cadastrar' }).click()
  await folha.getByLabel('Sobrenome').fill('Exemplo')
  await page.keyboard.press('Escape')
  await expect(folha.getByText(PERGUNTA)).toBeVisible()
  await folha.getByRole('button', { name: 'Descartar' }).click()
  await expect(folha).toBeHidden()
  conferir()
})

test('o Voltar do celular fecha a folha de cima, sem trocar de tela', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  // O teste não tem o botão do Android: guarda cada CloseWatcher para pedir o fechamento como ele pede
  await page.addInitScript(() => {
    const Nativo = window.CloseWatcher
    window.abertos = []
    window.CloseWatcher = class extends Nativo {
      constructor() { super(); window.abertos.push(this); this.addEventListener('close', () => this.destroy()) }
      destroy() { window.abertos = window.abertos.filter(w => w !== this); super.destroy() }
    }
    window.voltar = () => window.abertos.at(-1)?.requestClose()
  })
  const voltar = () => page.evaluate(() => window.voltar())
  await entrar(page)
  await page.goto('/clients')
  await page.getByText('Cliente Exemplo Um').first().click()
  await expect(page).toHaveURL(/\/cliente\?id=/)
  const endereco = page.url()
  const folhas = page.getByRole('dialog')

  // Limpa: fecha e continua na ficha
  await page.getByRole('button', { name: 'Agendar', exact: true }).first().click()
  await expect(folhas).toBeVisible()
  await voltar()
  await expect(folhas).toBeHidden()
  expect(page.url()).toBe(endereco)

  // Com algo digitado: pergunta, e descartar fecha
  await page.getByRole('button', { name: 'Agendar', exact: true }).first().click()
  await folhas.getByLabel('Valor em reais').fill('90')
  await voltar()
  await expect(folhas.getByText(PERGUNTA)).toBeVisible()
  await folhas.getByRole('button', { name: 'Descartar' }).click()
  await expect(folhas).toBeHidden()
  expect(page.url()).toBe(endereco)
  expect(await page.evaluate(() => window.abertos.length)).toBe(0)
  conferir()
})
