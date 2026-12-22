import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from 'next/constants.js'
import { execSync } from 'node:child_process'
import { buildProblems, devWarnings } from './env-check.mjs'

/** Versão do build: o commit (na Cloudflare ou pelo git). Sem ela, o aviso de versão nova fica desligado. */
function appVersion() {
  const fromHost = process.env.WORKERS_CI_COMMIT_SHA?.trim()
  if (fromHost) return fromHost.slice(0, 12)
  try {
    return execSync('git rev-parse --short=12 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return ''
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Site estático (pasta out/): a hospedagem (Cloudflare) só serve arquivos, sem servidor,
  // e o Firebase fica no plano gratuito (Spark). Todas as telas já rodam no navegador.
  output: 'export',
  images: { unoptimized: true },
  reactStrictMode: true,
  env: { NEXT_PUBLIC_APP_VERSION: appVersion() },
}

/** @param {string} phase */
export default function config(phase) {
  if (phase === PHASE_PRODUCTION_BUILD) {
    const problems = buildProblems(process.env)
    if (problems.length > 0) throw new Error(`Build interrompido. ${problems.join(' ')}`)
  }
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    devWarnings(process.env).forEach(text => console.warn(`\n  ATENÇÃO: ${text}\n`))
  }
  return nextConfig
}
