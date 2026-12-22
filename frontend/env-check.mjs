/**
 * Trava de ambiente: impede que um site de teste use o banco real (ou o contrário) e que
 * um build sem configuração seja publicado. Chamada pelo next.config.mjs.
 */

/** Projeto Firebase do site no ar. */
export const PRODUCTION_PROJECT = 'blush-producao'

/** Banco de antes dos espaços, guardado como cópia de segurança. Também tem dados reais. */
export const LEGACY_PROJECT = 'amaquiagem-system'

export const REAL_PROJECTS = [PRODUCTION_PROJECT, LEGACY_PROJECT]

export const REQUIRED_VARS = [
  'NEXT_PUBLIC_FIREBASE_API_KEY',
  'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
  'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
  'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
  'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
  'NEXT_PUBLIC_FIREBASE_APP_ID',
]

/**
 * Para onde vai o build, ou null fora da hospedagem (CI e computador).
 * Na Cloudflare, só a main é Production: qualquer outra branch conta como Preview.
 * @param {Record<string, string | undefined>} env
 * @returns {{ host: string, target: 'production' | 'preview' } | null}
 */
export function deployTarget(env) {
  if (env.WORKERS_CI === '1') {
    return { host: 'da Cloudflare', target: env.WORKERS_CI_BRANCH === 'main' ? 'production' : 'preview' }
  }
  return null
}

/**
 * Problemas que impedem o build.
 * @param {Record<string, string | undefined>} env
 * @returns {string[]}
 */
export function buildProblems(env) {
  const missing = REQUIRED_VARS.filter(name => !env[name]?.trim() || env[name] === 'COLE_AQUI')
  if (missing.length > 0) return [`Faltam variáveis do Firebase: ${missing.join(', ')}`]

  const project = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  const deploy = deployTarget(env)
  if (deploy && env.NEXT_PUBLIC_FIREBASE_EMULATOR) {
    return [`A variável NEXT_PUBLIC_FIREBASE_EMULATOR é só para os testes de tela. Tire-a ${deploy.host}.`]
  }
  if (deploy?.target === 'preview' && REAL_PROJECTS.includes(project)) {
    return [`O Preview ${deploy.host} está apontando para o banco real (${project}). Use o projeto de testes.`]
  }
  if (deploy?.target === 'production' && project !== PRODUCTION_PROJECT) {
    return [`A Production ${deploy.host} está apontando para ${project}, e o banco do site é ${PRODUCTION_PROJECT}.`]
  }
  return []
}

/**
 * Avisos no "npm run dev" (não impedem de rodar).
 * @param {Record<string, string | undefined>} env
 * @returns {string[]}
 */
export function devWarnings(env) {
  const warnings = []
  if (buildProblems({ ...env, WORKERS_CI: undefined }).length > 0) {
    warnings.push('Configure o frontend/.env.local a partir do .env.example.')
  }
  const project = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  if (REAL_PROJECTS.includes(project)) {
    warnings.push(`Você está no BANCO REAL (${project}). O que salvar aqui muda dados de verdade.`)
  }
  return warnings
}
