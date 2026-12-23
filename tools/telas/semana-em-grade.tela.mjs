import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'
import { CONTA } from './preparar.mjs'

/** A quarta-feira de daqui a três semanas: uma semana sem nada nos dados de exemplo. */
function quarta() {
  const d = new Date()
  d.setDate(d.getDate() + 21 - d.getDay() + 3)
  return d
}
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const porExtenso = d => new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(d)

test('no computador, a semana aparece em grade e agenda no horário clicado', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  const dia = quarta()
  const nome = porExtenso(dia)
  await page.goto(`/schedule?dia=${iso(dia)}`)
  const folha = page.getByRole('dialog')
  const coluna = page.getByRole('group', { name: new RegExp(`^${nome}$`, 'i') })

  // A barra lateral mostra o nome do espaço quando ele acaba de carregar
  await expect(page.getByRole('complementary').getByText(CONTA.tenantName)).toBeVisible()

  // Sete dias lado a lado, sem passar da largura
  await expect(page.getByRole('group', { name: 'Dias da semana' }).getByRole('button')).toHaveCount(7)
  await expect(page.getByRole('button', { name: new RegExp(`^${nome}: 0 atendimentos`, 'i') })).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await semProblemasGraves(page)

  // Um Tab só para os horários; as setas andam por eles
  const livre = (d, hora) => page.getByRole('button', { name: `Agendar ${porExtenso(d)} às ${hora}`, exact: true })
  await expect(page.locator('[data-slot][tabindex="0"]')).toHaveCount(1)
  await livre(dia, '10:00').focus()
  await page.keyboard.press('ArrowDown')
  await expect(livre(dia, '10:30')).toBeFocused()
  const quinta = new Date(dia); quinta.setDate(dia.getDate() + 1)
  await page.keyboard.press('ArrowRight')
  await expect(livre(quinta, '10:30')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowUp')
  await expect(livre(dia, '10:00')).toBeFocused()

  // Enter abre o agendamento com dia e hora preenchidos
  await page.keyboard.press('Enter')
  await expect(folha.getByRole('heading', { name: 'Novo agendamento' })).toBeVisible()
  await expect(folha.getByLabel('Outro horário')).toHaveValue('10:00')
  await folha.getByLabel('Buscar cliente').fill('Exemplo Um')
  await folha.getByRole('button', { name: /Cliente Exemplo Um/ }).first().click()
  await folha.getByRole('button', { name: /Noiva \(exemplo\)/ }).click()
  await folha.getByRole('button', { name: /^Agendar/ }).click()
  await expect(folha).toBeHidden()

  // Entra na grade com a situação em texto, ocupa o horário e abre o detalhe
  const caixa = coluna.getByRole('button', { name: /Cliente Exemplo Um.*Agendado · 10:00.*Noiva/ })
  await expect(caixa).toBeVisible()
  await expect(caixa).toContainText('Agendado')
  await expect(livre(dia, '10:00')).toHaveCount(0)
  await semProblemasGraves(page)
  await caixa.click()
  await expect(folha.getByText('Cliente Exemplo Um').first()).toBeVisible()
  await folha.getByRole('button', { name: 'Fechar' }).click()

  // Bloquear uma faixa e liberar pela grade
  await page.getByRole('button', { name: 'Bloquear horário' }).click()
  await folha.getByLabel('Começo do bloqueio').fill('14:00')
  await folha.getByLabel('Fim do bloqueio').fill('16:00')
  await folha.getByRole('button', { name: 'Bloquear', exact: true }).click()
  await expect(coluna.getByText('Bloqueado')).toBeVisible()
  await expect(livre(dia, '14:30')).toHaveCount(0)
  await coluna.getByRole('button', { name: /^Liberar o bloqueio/ }).click()
  await expect(livre(dia, '14:30')).toBeVisible()

  // Trocar para o mês e voltar mantém o foco no botão; no celular continua a lista do dia
  await page.getByRole('tab', { name: 'Mês' }).click()
  await expect(page.getByText('Toque num dia para ver os atendimentos.')).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Mês' })).toBeFocused()
  await page.getByRole('tab', { name: 'Semana' }).click()
  await expect(caixa).toBeVisible()
  await page.setViewportSize({ width: 360, height: 780 })
  await expect(coluna).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Cliente Exemplo Um/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Agendar neste dia' })).toBeVisible()
  conferir()
})
