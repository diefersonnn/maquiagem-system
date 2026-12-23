import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

test('no Caixa, a cliente vem primeiro e o serviço embaixo', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  // O espaço de exemplo tem uma receita de doze dias atrás, que pode ser do mês passado
  const mes = new Date(Date.now() - 12 * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 7)
  await page.goto(`/financial?mes=${mes}`)
  const linha = page.getByRole('button', { name: /Cliente Exemplo Dois.*Noiva/ })
  await expect(linha).toHaveText(/^Cliente Exemplo DoisNoiva \(exemplo\) · PixR\$\s650,50$/)
  await semProblemasGraves(page)

  // Tocar continua abrindo o atendimento
  await linha.click()
  await expect(page.getByRole('dialog')).toContainText('Cliente Exemplo Dois')
  conferir()
})
