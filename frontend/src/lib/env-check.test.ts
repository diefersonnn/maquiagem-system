import { describe, expect, it } from 'vitest'
import { buildProblems, devWarnings, PRODUCTION_PROJECT, REQUIRED_VARS } from '../../env-check.mjs'

const envFor = (project: string, extra: Record<string, string> = {}): Record<string, string | undefined> => ({
  ...Object.fromEntries(REQUIRED_VARS.map(name => [name, 'valor'])),
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: project,
  ...extra,
})

describe('buildProblems', () => {
  it('aceita cada ambiente no seu projeto', () => {
    expect(buildProblems(envFor(PRODUCTION_PROJECT, { VERCEL_ENV: 'production' }))).toEqual([])
    expect(buildProblems(envFor('projeto-de-testes', { VERCEL_ENV: 'preview' }))).toEqual([])
    expect(buildProblems(envFor('ci-placeholder'))).toEqual([]) // fora da Vercel (CI e computador)
  })

  it('barra o Preview no banco real e a Production em outro banco', () => {
    expect(buildProblems(envFor(PRODUCTION_PROJECT, { VERCEL_ENV: 'preview' }))[0]).toContain('banco real')
    expect(buildProblems(envFor('projeto-de-testes', { VERCEL_ENV: 'production' }))[0]).toContain('projeto-de-testes')
  })

  it('barra variável ausente, vazia ou ainda com o texto do exemplo', () => {
    for (const value of [undefined, ' ', 'COLE_AQUI']) {
      const env = { ...envFor(PRODUCTION_PROJECT), NEXT_PUBLIC_FIREBASE_API_KEY: value }
      expect(buildProblems(env)).toEqual(['Faltam variáveis do Firebase: NEXT_PUBLIC_FIREBASE_API_KEY'])
    }
  })
})

describe('devWarnings', () => {
  it('avisa quando o computador está no banco real', () => {
    expect(devWarnings(envFor(PRODUCTION_PROJECT))[0]).toContain('BANCO REAL')
    expect(devWarnings(envFor('projeto-de-testes'))).toEqual([])
  })

  it('avisa quando falta configurar', () => {
    expect(devWarnings({})).toEqual(['Configure o frontend/.env.local a partir do .env.example.'])
  })
})
