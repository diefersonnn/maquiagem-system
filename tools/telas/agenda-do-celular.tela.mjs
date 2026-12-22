import { expect, test } from '@playwright/test'
import { entrar } from './ajuda.mjs'

test('põe um atendimento futuro na agenda do celular (.ics)', async ({ page }) => {
  await entrar(page)
  await page.getByText('Cliente Exemplo Três').first().click()
  const folha = page.getByRole('dialog')
  const [arquivo] = await Promise.all([
    page.waitForEvent('download'),
    folha.getByRole('button', { name: /Pôr na agenda do celular/ }).click(),
  ])
  expect(arquivo.suggestedFilename()).toMatch(/^atendimento-.+\.ics$/)
  const texto = Buffer.concat(await (await arquivo.createReadStream()).toArray()).toString('utf8')
  expect(texto).toContain('BEGIN:VEVENT')
  expect(texto).toContain('SUMMARY:Cliente Exemplo Três · Noiva (exemplo)')
  expect(texto).toMatch(/DTSTART:\d{8}T140000Z/) // 11h em Brasília
})
