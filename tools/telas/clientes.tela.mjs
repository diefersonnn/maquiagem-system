import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole } from './ajuda.mjs'

async function abrirCliente(page, nome) {
  await page.getByRole('link', { name: 'Clientes' }).click()
  await page.getByLabel(/Buscar/).fill(nome)
  await page.getByText(nome).first().click()
  await page.waitForURL('**/cliente**')
}

test('alergia só salva com a autorização marcada, e a data fica', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await abrirCliente(page, 'Cliente Exemplo Um')

  await page.getByRole('button', { name: 'Editar' }).first().click()
  const folha = page.getByRole('dialog')
  await expect(folha.getByLabel('Alergias')).toHaveValue('Látex')
  const autorizou = folha.getByRole('checkbox', { name: /autorizou anotar/ })
  await expect(autorizou).not.toBeChecked()

  await folha.getByRole('button', { name: /Salvar/ }).click()
  await expect(folha.getByText(/Marque que a pessoa autorizou/)).toBeVisible()

  await autorizou.check()
  await folha.getByRole('button', { name: /Salvar/ }).click()
  await expect(folha).toBeHidden()

  await page.getByRole('button', { name: 'Editar' }).first().click()
  await expect(page.getByRole('dialog').getByRole('checkbox', { name: /autorizou anotar/ })).toBeChecked()
  await expect(page.getByRole('dialog').getByText(/^Desde \d{2}\/\d{2}\/\d{4}$/)).toBeVisible()
  conferir()
})

test('a busca continua ao voltar da ficha, e tocar em Clientes começa de novo', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await abrirCliente(page, 'Exemplo Três')

  await page.getByRole('button', { name: 'Voltar' }).click()
  const busca = page.getByLabel(/Buscar/)
  await expect(busca).toHaveValue('Exemplo Três')
  await expect(page.getByText('Cliente Exemplo Um')).toHaveCount(0)
  // Nome ou telefone de cliente não vai para o endereço da página
  expect(new URL(page.url()).search).toBe('')

  await page.getByRole('link', { name: 'Clientes' }).click()
  await expect(busca).toHaveValue('')
  await expect(page.getByText('Cliente Exemplo Um')).toBeVisible()
  conferir()
})

test('baixa os dados de uma pessoa num arquivo de texto', async ({ page }) => {
  await entrar(page)
  await abrirCliente(page, 'Cliente Exemplo Três')
  const [arquivo] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Baixar os dados desta pessoa/ }).click(),
  ])
  expect(arquivo.suggestedFilename()).toMatch(/^dados-cliente-exemplo-tres-\d{4}-\d{2}-\d{2}\.txt$/)
  const texto = await (await arquivo.createReadStream()).toArray().then(partes => Buffer.concat(partes).toString('utf8'))
  expect(texto).toContain('Dados de Cliente Exemplo Três guardados por Estúdio Exemplo')
  expect(texto).toContain('Facebook: Exemplo Três')
  expect(texto).toContain('ATENDIMENTOS (2)')
  expect(texto).toContain('Observação: Chega 30 min antes')
})

