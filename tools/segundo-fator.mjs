/**
 * Segundo fator (app autenticador) da conta de suporte. Uso no README, em "Segundo fator".
 *
 *   --ver                 mostra se o TOTP está ligado no projeto e quem tem app autenticador
 *   --ligar               liga o TOTP no projeto (precisa do Identity Platform)
 *   --tirar --email <e>   tira o app autenticador de uma conta (celular perdido): ela volta a entrar só com a senha
 *
 * Sempre com --projeto <id> e --chave <arquivo> (chave da conta de serviço, apagada no fim).
 */
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { cert, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

const { values } = parseArgs({
  options: {
    projeto: { type: 'string' }, chave: { type: 'string' }, email: { type: 'string' },
    ver: { type: 'boolean' }, ligar: { type: 'boolean' }, tirar: { type: 'boolean' },
  },
})

async function main() {
  if (!values.projeto || !values.chave || [values.ver, values.ligar, values.tirar].filter(Boolean).length !== 1) {
    throw new Error('Use --projeto <id> --chave <arquivo> e uma só ação: --ver, --ligar ou --tirar --email <e-mail>.')
  }
  const key = JSON.parse(readFileSync(values.chave, 'utf8'))
  if (key.project_id !== values.projeto) throw new Error(`A chave é do projeto ${key.project_id}, e não de ${values.projeto}.`)
  const auth = getAuth(initializeApp({ credential: cert(key), projectId: values.projeto }))

  if (values.ligar) {
    // adjacentIntervals: aceita o código de até 5 períodos de 30 s antes ou depois, para relógio de celular atrasado
    await auth.projectConfigManager().updateProjectConfig({
      multiFactorConfig: { providerConfigs: [{ state: 'ENABLED', totpProviderConfig: { adjacentIntervals: 5 } }] },
    })
    return console.log('TOTP ligado. Agora entre no app com a conta de suporte e ligue o app autenticador.')
  }

  if (values.tirar) {
    if (!values.email) throw new Error('Informe --email <e-mail da conta>.')
    const user = await auth.getUserByEmail(values.email)
    await auth.updateUser(user.uid, { multiFactor: { enrolledFactors: null } })
    return console.log(`App autenticador tirado de ${values.email}. Ela entra só com a senha até ligar de novo.`)
  }

  const config = await auth.projectConfigManager().getProjectConfig()
  const totp = config.multiFactorConfig?.providerConfigs?.find(p => p.totpProviderConfig)
  console.log(`TOTP no projeto: ${totp?.state ?? 'DESLIGADO'}`)
  let page
  do {
    page = await auth.listUsers(1000, page?.pageToken)
    for (const u of page.users) if (u.multiFactor?.enrolledFactors?.length) console.log(`  com app autenticador: ${u.email}`)
  } while (page.pageToken)
}

main().catch(err => {
  console.error(`\nParou: ${err.message}`)
  process.exitCode = 1
})
