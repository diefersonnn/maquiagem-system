import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'

/** Daqui a 5 dias (aaaa-mm-dd), no fuso do app. */
function emCincoDias() {
  const d = new Date()
  d.setDate(d.getDate() + 5)
  return d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
}

async function almoco(page, ligado) {
  await page.goto('/settings?tab=agenda')
  const chave = page.getByRole('switch', { name: 'Tem almoço' })
  await expect(chave).toHaveAttribute('aria-checked', String(!ligado))
  await chave.click()
  await page.getByRole('button', { name: 'Salvar horário' }).click()
  await expect(page.getByText('Horário salvo')).toBeVisible()
}

test('horário de trabalho: não sugere o almoço, avisa antes e bloqueia horários', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)

  await almoco(page, true)
  await page.goto('/settings?tab=agenda')
  await expect(page.getByLabel('Almoço: começo')).toHaveValue('12:00')
  await semProblemasGraves(page)

  // Agendar no almoço: o horário não aparece entre os livres, e o app avisa
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'Novo agendamento' }).click()
  const folha = page.getByRole('dialog')
  await folha.getByLabel('Buscar cliente').fill('Cliente Exemplo Dois')
  await folha.getByRole('button', { name: /Cliente Exemplo Dois/ }).first().click()
  await folha.getByRole('button', { name: /Maquiagem social/ }).click()
  await folha.getByRole('button', { name: 'Outro dia' }).click()
  await folha.getByLabel('Dia').fill(emCincoDias())
  await expect(folha.getByRole('button', { name: '11:00', exact: true })).toBeVisible()
  await expect(folha.getByRole('button', { name: '12:00', exact: true })).toHaveCount(0)
  await folha.getByLabel('Outro horário').fill('12:30')
  await expect(folha.getByText('Pega o horário do almoço (12:00 às 13:00).')).toBeVisible()
  await expect(folha.getByRole('button', { name: 'Agendar mesmo assim' })).toBeVisible()
  await page.keyboard.press('Escape')
  await folha.getByRole('button', { name: 'Descartar' }).click()
  await expect(folha).toBeHidden()

  // Bloquear uma faixa na Agenda e liberar de novo
  await page.goto(`/schedule?dia=${emCincoDias()}`)
  await page.getByRole('button', { name: 'Bloquear horário' }).click()
  const bloqueio = page.getByRole('dialog')
  await bloqueio.getByLabel('Começo do bloqueio').fill('15:00')
  await bloqueio.getByLabel('Fim do bloqueio').fill('16:00')
  await bloqueio.getByLabel('Motivo (opcional)').fill('Curso')
  await bloqueio.getByRole('button', { name: 'Bloquear', exact: true }).click()
  await expect(bloqueio).toBeHidden()
  await expect(page.getByText('Bloqueado · 15:00 às 16:00')).toBeVisible()
  await expect(page.getByText('Curso')).toBeVisible()
  await page.getByRole('button', { name: 'Fechar aviso' }).click()
  await expect(page.getByText('Horário bloqueado')).toBeHidden()
  await semProblemasGraves(page)
  await page.getByRole('button', { name: 'Liberar o bloqueio 15:00 às 16:00' }).click()
  await expect(page.getByText('Bloqueado · 15:00 às 16:00')).toBeHidden()

  // Volta como estava, para os outros testes
  await almoco(page, false)
  conferir()
})
