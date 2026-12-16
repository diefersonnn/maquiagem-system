/** Variáveis do servidor, preenchidas no painel da Cloudflare. Nenhuma fica no repositório. */
import { PRODUCTION_PROJECT } from '../frontend/env-check.mjs'

export const REQUIRED_VARS = [
  // Do projeto Firebase, as mesmas do app
  'FIREBASE_PROJECT_ID',
  'FIREBASE_API_KEY',
  // Endereço do app, o único que pode chamar o servidor pelo navegador
  'APP_ORIGIN',
  // Segredos: chave da API e senha dos avisos do Asaas, e a conta de cobrança no Firebase
  'ASAAS_KEY',
  'ASAAS_WEBHOOK_TOKEN',
  'BILLING_EMAIL',
  'BILLING_PASSWORD',
]

const REAL_KEY = '$aact_prod_'
const TEST_KEY = '$aact_hmlg_'

/**
 * Motivo para o servidor não funcionar, ou null. Cobrança de verdade só com o banco de verdade.
 * @param {Record<string, string | undefined>} env
 */
export function configProblem(env) {
  const missing = REQUIRED_VARS.filter(name => !env[name]?.trim())
  if (missing.length > 0) return `Faltam variáveis: ${missing.join(', ')}`
  if (env.ASAAS_WEBHOOK_TOKEN.length < 32) return 'A ASAAS_WEBHOOK_TOKEN precisa ter 32 caracteres ou mais'
  const real = env.ASAAS_KEY.startsWith(REAL_KEY)
  if (!real && !env.ASAAS_KEY.startsWith(TEST_KEY)) return 'A ASAAS_KEY não parece uma chave do Asaas'
  if (real !== (env.FIREBASE_PROJECT_ID === PRODUCTION_PROJECT)) {
    return `A chave do Asaas é ${real ? 'de produção' : 'do sandbox'}, e o banco é o ${env.FIREBASE_PROJECT_ID}`
  }
  return null
}

/** @param {Record<string, string | undefined>} env */
export const asaasUrl = env =>
  env.ASAAS_URL ?? (env.ASAAS_KEY.startsWith(REAL_KEY) ? 'https://api.asaas.com/v3' : 'https://api-sandbox.asaas.com/v3')
