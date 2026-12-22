import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

const VCF = [
  'BEGIN:VCARD', 'VERSION:3.0', 'N:Importada;Pessoa;;;', 'TEL;TYPE=CELL:+55 11 97654-0001', 'BDAY:1992-07-14', 'END:VCARD',
  'BEGIN:VCARD', 'VERSION:3.0', 'FN:Sem Celular', 'END:VCARD',
].join('\r\n')

test('importar contatos de um .vcf: mostra antes e grava ao confirmar', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.goto('/settings?tab=importar')
  await page.getByLabel('Arquivo de contatos').setInputFiles({ name: 'contatos.vcf', mimeType: 'text/vcard', buffer: Buffer.from(VCF) })

  await expect(page.getByText('1 contato novo')).toBeVisible()
  await expect(page.getByText('1 sem nome ou sem celular com DDD')).toBeVisible()
  await expect(page.getByText('(11) 97654-0001 · aniversário 14/07')).toBeVisible()
  await semProblemasGraves(page)
  await page.getByRole('button', { name: 'Importar 1 contato' }).click()
  await expect(page.getByText('1 contato importado')).toBeVisible()

  // De novo: agora já está cadastrada
  await page.getByLabel('Arquivo de contatos').setInputFiles({ name: 'contatos.vcf', mimeType: 'text/vcard', buffer: Buffer.from(VCF) })
  await expect(page.getByText('0 contatos novos')).toBeVisible()
  await expect(page.getByText('1 já cadastrado ou repetido')).toBeVisible()

  await page.getByRole('link', { name: 'Clientes' }).click()
  await page.getByLabel(/Buscar/).fill('Pessoa Importada')
  await expect(page.getByText('Pessoa Importada')).toBeVisible()
  conferir()
})
