import { expect, test } from '@playwright/test'
import { entrar, semProblemasGraves } from './ajuda.mjs'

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

test('escolhe vários atendimentos na Agenda e baixa um arquivo só', async ({ page }) => {
  await entrar(page)
  await page.goto('/schedule')
  await page.getByRole('button', { name: 'Pôr na agenda do celular' }).click()
  const folha = page.getByRole('dialog')
  await folha.getByRole('tab', { name: 'Próximos 30 dias' }).click()
  await expect(folha.getByText('Cliente Exemplo Três')).toBeVisible()
  // Atendimentos passados, feitos ou com falta não entram
  await expect(folha.getByText('Cliente Antiga')).toHaveCount(0)

  await folha.getByRole('button', { name: 'Desmarcar todos' }).click()
  await expect(folha.getByRole('button', { name: 'Marque pelo menos um' })).toBeDisabled()
  await folha.getByRole('button', { name: 'Marcar todos' }).click()
  await semProblemasGraves(page)
  await page.screenshot({ path: 'telas/resultados/agenda-varios.png' })

  const [arquivo] = await Promise.all([
    page.waitForEvent('download'),
    folha.getByRole('button', { name: /^Pôr \d+ atendimento/ }).click(),
  ])
  expect(arquivo.suggestedFilename()).toMatch(/^atendimentos-.+\.ics$/)
  const texto = Buffer.concat(await (await arquivo.createReadStream()).toArray()).toString('utf8')
  expect(texto.match(/BEGIN:VCALENDAR/g)).toHaveLength(1)
  expect(texto).toContain('SUMMARY:Cliente Exemplo Três · Noiva (exemplo)')
  expect(texto).toContain('UID:ex-atendimento-7@agenda')
})
