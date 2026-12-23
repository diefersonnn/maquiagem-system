import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole } from './ajuda.mjs'

const dentro = page => page.evaluate(() => {
  const folhas = document.querySelectorAll('[role="dialog"]')
  return folhas[folhas.length - 1].contains(document.activeElement)
})

test('com a folha aberta, o Tab dá a volta dentro dela', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  const novo = page.getByRole('button', { name: 'Novo agendamento' })
  await novo.click()
  const folha = page.getByRole('dialog')
  const fechar = folha.getByRole('button', { name: 'Fechar' })
  const agendar = folha.getByRole('button', { name: /^Agendar/ })
  await expect(folha).toBeFocused()

  // Para trás a partir do começo: vai ao último botão. Para a frente a partir dele: volta ao primeiro
  await page.keyboard.press('Shift+Tab')
  await expect(agendar).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(fechar).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(agendar).toBeFocused()

  // Uma volta inteira e mais um pouco, sem sair da folha
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab')
    expect(await dentro(page), `Tab ${i + 1}`).toBe(true)
  }

  // Fechada a folha, o foco volta ao botão que a abriu
  await page.keyboard.press('Escape')
  await expect(folha).toBeHidden()
  await expect(novo).toBeFocused()
  conferir()
})
