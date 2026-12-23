import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

test('Feito e Faltou têm Desfazer, que devolve Confirmado e o Caixa de antes', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  // O próximo do espaço de exemplo é às 19:00
  const agora = new Date()
  agora.setHours(17, 0, 0, 0)
  await page.clock.setFixedTime(agora)
  await entrar(page)

  const cartao = page.getByRole('region', { name: 'Próximo atendimento' })
  await cartao.getByRole('button', { name: 'Feito' }).click()
  const desfazer = page.getByRole('button', { name: 'Desfazer' })
  await expect(desfazer).toBeVisible()
  for (const botao of [desfazer, page.getByRole('button', { name: 'Fechar aviso' })]) {
    const { width, height } = await botao.boundingBox()
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44)
  }
  await semProblemasGraves(page)
  await desfazer.click()
  await expect(page.getByText('Desfeito: voltou para Confirmado')).toBeVisible()

  // De volta ao cartão, e o detalhe mostra a situação de antes
  await cartao.getByText('Cliente Exemplo Dois').click()
  const folha = page.getByRole('dialog')
  await expect(folha.getByText('Confirmado')).toBeVisible()
  await folha.getByRole('button', { name: 'Faltou' }).click()
  await expect(folha).toBeHidden()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(cartao).toContainText('Cliente Exemplo Dois')

  // Nada de hoje ficou no Caixa
  await page.goto('/financial')
  await expect(page.getByText('Recebido em')).toBeVisible()
  await expect(page.getByRole('button', { name: /Maquiagem social \(exemplo\).*Cliente Exemplo Dois|Cliente Exemplo Dois.*Maquiagem social/ })).toHaveCount(0)
  conferir()
})
