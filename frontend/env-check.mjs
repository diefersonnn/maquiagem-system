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
 * Problemas que impedem o build.
 * @param {Record<string, string | undefined>} env
 * @returns {string[]}
 */
export function buildProblems(env) {
  const missing = REQUIRED_VARS.filter(name => !env[name]?.trim() || env[name] === 'COLE_AQUI')
  if (missing.length > 0) return [`Faltam variáveis do Firebase: ${missing.join(', ')}`]

  const project = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  if (env.VERCEL_ENV === 'preview' && REAL_PROJECTS.includes(project)) {
    return [`O Preview da Vercel está apontando para o banco real (${project}). Use o projeto de testes.`]
  }
  if (env.VERCEL_ENV === 'production' && project !== PRODUCTION_PROJECT) {
    return [`A Production da Vercel está apontando para ${project}, e o banco do site é ${PRODUCTION_PROJECT}.`]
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
  if (buildProblems({ ...env, VERCEL_ENV: undefined }).length > 0) {
    warnings.push('Configure o frontend/.env.local a partir do .env.example.')
  }
  const project = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  if (REAL_PROJECTS.includes(project)) {
    warnings.push(`Você está no BANCO REAL (${project}). O que salvar aqui muda dados de verdade.`)
  }
  return warnings
}
