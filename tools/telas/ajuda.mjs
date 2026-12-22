// Passos comuns dos testes de tela.
import AxeBuilder from '@axe-core/playwright'
import { expect } from '@playwright/test'
import { CONTA } from './preparar.mjs'

export async function entrar(page, conta = CONTA) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(conta.email)
  await page.getByLabel('Senha', { exact: true }).fill(conta.password)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.waitForURL('**/dashboard')
  await expect(page.getByRole('main').getByText(conta.tenantName)).toBeVisible()
}

/** Acessibilidade: falha só nos problemas graves e críticos do axe. */
export async function semProblemasGraves(page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  const graves = violations
    .filter(v => v.impact === 'serious' || v.impact === 'critical')
    .map(v => `${v.id} (${v.impact}): ${v.help} em ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`)
  expect(graves, graves.join('\n')).toEqual([])
}

/** O app não pode escrever erro no console (falha de regra, script recusado etc.). */
export function semErrosNoConsole(page) {
  const erros = []
  page.on('pageerror', e => erros.push(e.message))
  page.on('console', m => {
    // O Firebase tenta carregar o apis.google.com para o login com o Google, que o app não usa
    if (m.type() === 'error' && !/apis\.google\.com|ERR_TUNNEL_CONNECTION_FAILED/.test(m.text())) erros.push(m.text())
  })
  return () => expect(erros, erros.join('\n')).toEqual([])
}
