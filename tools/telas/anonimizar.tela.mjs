import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole } from './ajuda.mjs'

test('anonimiza uma cliente com histórico e o nome some do Caixa', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page)
  await page.getByRole('link', { name: 'Clientes' }).click()
  await page.getByLabel(/Buscar/).fill('Cliente Antiga')
  await page.getByText('Cliente Antiga').first().click()
  await page.waitForURL('**/cliente**')

  const botao = page.getByRole('button', { name: /Anonimizar cadastro/ })
  await botao.evaluate(el => el.scrollIntoView({ block: 'center' }))
  const caixa = await botao.boundingBox()
  await page.mouse.move(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(2500)
  await page.mouse.up()

  await expect(page.getByRole('heading', { name: 'Cadastro removido' })).toBeVisible()
  await expect(page.getByText('(00) 90000-0004')).toHaveCount(0)
  await expect(botao).toHaveCount(0)

  await page.getByRole('link', { name: 'Caixa' }).click()
  await expect(page.getByText(/Cliente Antiga/)).toHaveCount(0)
  conferir()
})
