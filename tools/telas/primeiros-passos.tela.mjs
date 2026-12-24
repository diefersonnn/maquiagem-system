import { expect, test } from '@playwright/test'
import { entrar, semErrosNoConsole, semProblemasGraves } from './ajuda.mjs'
import { NOVA } from './preparar.mjs'

test('conta nova: cartão Primeiros passos marcado pelos dados, e Esconder vale no aparelho', async ({ page }) => {
  const conferir = semErrosNoConsole(page)
  await entrar(page, NOVA)
  const cartao = page.getByRole('region', { name: 'Primeiros passos' })
  await expect(cartao).toBeVisible()
  await expect(cartao.getByRole('link', { name: /Diga quando você atende/ })).toBeVisible()
  await expect(cartao.getByRole('link', { name: /Instale o app no celular/ })).toHaveAttribute('href', '/settings?tab=instalar')
  await semProblemasGraves(page)

  await cartao.getByRole('button', { name: 'Esconder' }).click()
  await expect(cartao).toBeHidden()
  await page.reload()
  await expect(page.getByRole('main').getByText(NOVA.tenantName)).toBeVisible()
  await expect(page.getByRole('region', { name: 'Primeiros passos' })).toHaveCount(0)
  conferir()
})
