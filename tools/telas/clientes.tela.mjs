import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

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

  await page.getByRole('button', { name: 'Editar' }).click()
  const folha = page.getByRole('dialog')
  await expect(folha.getByLabel('Alergias')).toHaveValue('Látex')
  const autorizou = folha.getByRole('checkbox', { name: /autorizou anotar/ })
  await expect(autorizou).not.toBeChecked()
  // Pergunta pronta para pedir a autorização pelo contato dela, até marcar
  const pedir = folha.getByRole('link', { name: 'Pedir a autorização' })
  await expect(pedir).toHaveAttribute('href', /wa\.me\/.*alergia/)
  await semProblemasGraves(page)

  await folha.getByRole('button', { name: /Salvar/ }).click()
  await expect(folha.getByText(/Marque que a pessoa autorizou/)).toBeVisible()

  await autorizou.check()
  await expect(pedir).toBeHidden()
  await folha.getByRole('button', { name: /Salvar/ }).click()
  await expect(folha).toBeHidden()

  await page.getByRole('button', { name: 'Editar' }).click()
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

/** O texto digitado cabe no campo, sem rolar para o lado. */
const cabeInteiro = campo => campo.evaluate(el => el.scrollWidth <= el.clientWidth)

test('o telefone aparece inteiro ao cadastrar, também no cadastro rápido', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)

  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 780 })

    await page.getByRole('link', { name: 'Clientes' }).click()
    await page.getByRole('button', { name: 'Cadastrar' }).first().click()
    const folha = page.getByRole('dialog')
    await folha.getByRole('textbox', { name: 'WhatsApp' }).fill('00900000123')
    await expect(folha.getByRole('textbox', { name: 'WhatsApp' })).toHaveValue('(00) 90000-0123')
    expect(await cabeInteiro(folha.getByRole('textbox', { name: 'WhatsApp' }))).toBe(true)
    await semProblemasGraves(page)

    // Trocar de sistema sem querer não apaga o número
    const sistema = folha.getByRole('group', { name: 'Sistema de contato' })
    await sistema.getByRole('button', { name: 'Instagram' }).click()
    await expect(folha.getByRole('textbox', { name: 'Instagram' })).toHaveValue('')
    await sistema.getByRole('button', { name: 'WhatsApp' }).click()
    await expect(folha.getByRole('textbox', { name: 'WhatsApp' })).toHaveValue('(00) 90000-0123')
    await page.reload() // sai da folha sem salvar

    await page.getByRole('button', { name: 'Novo agendamento' }).click()
    await folha.getByLabel('Buscar cliente').fill('Pessoa que não existe')
    await folha.getByRole('button', { name: /Cadastrar/ }).click()
    await folha.getByRole('textbox', { name: 'WhatsApp' }).fill('00900000123')
    expect(await cabeInteiro(folha.getByRole('textbox', { name: 'WhatsApp' }))).toBe(true)
    await page.reload() // sai da folha sem salvar
  }

  // Quem já tem contato abre com o sistema certo marcado
  await abrirCliente(page, 'Cliente Exemplo Dois')
  await page.getByRole('button', { name: 'Editar' }).first().click()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Instagram' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('dialog').getByRole('textbox', { name: 'Instagram' })).toHaveValue(/^@/)
  conferir()
})
