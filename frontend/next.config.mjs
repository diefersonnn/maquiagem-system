import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from 'next/constants.js'
import { buildProblems, devWarnings } from './env-check.mjs'

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Site estático (pasta out/): a hospedagem (Vercel ou Cloudflare) só serve arquivos, sem servidor,
  // e o Firebase fica no plano gratuito (Spark). Todas as telas já rodam no navegador.
  output: 'export',
  images: { unoptimized: true },
  reactStrictMode: true,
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
