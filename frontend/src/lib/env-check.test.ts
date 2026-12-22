import { describe, expect, it } from 'vitest'
import { buildProblems, deployTarget, devWarnings, LEGACY_PROJECT, PRODUCTION_PROJECT, REQUIRED_VARS } from '../../env-check.mjs'

const envFor = (project: string, extra: Record<string, string> = {}): Record<string, string | undefined> => ({
  ...Object.fromEntries(REQUIRED_VARS.map(name => [name, 'valor'])),
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: project,
  ...extra,
})

// O que cada hospedagem informa no build
const HOSTS = {
  Cloudflare: {
    production: { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' },
    preview: { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'uma-branch' },
  },
}

describe('deployTarget', () => {
  it('na Cloudflare, só a main é Production', () => {
    expect(deployTarget(HOSTS.Cloudflare.production)?.target).toBe('production')
    expect(deployTarget(HOSTS.Cloudflare.preview)?.target).toBe('preview')
    expect(deployTarget({ WORKERS_CI: '1' })?.target).toBe('preview') // sem o nome da branch, o lado seguro
  })

  it('fora da hospedagem (CI e computador), não há destino', () => {
    expect(deployTarget({})).toBeNull()
    expect(buildProblems(envFor('ci-placeholder'))).toEqual([])
  })
})

describe.each(Object.entries(HOSTS))('buildProblems na %s', (host, { production, preview }) => {
  it('aceita cada ambiente no seu projeto', () => {
    expect(buildProblems(envFor(PRODUCTION_PROJECT, production))).toEqual([])
    expect(buildProblems(envFor('projeto-de-testes', preview))).toEqual([])
  })

  it('barra o Preview nos bancos com dados reais e a Production em outro banco', () => {
    for (const project of [PRODUCTION_PROJECT, LEGACY_PROJECT]) {
      const [problem] = buildProblems(envFor(project, preview))
      expect(problem).toContain('banco real')
      expect(problem).toContain(host)
    }
    for (const project of ['projeto-de-testes', LEGACY_PROJECT]) {
      expect(buildProblems(envFor(project, production))[0]).toContain(project)
    }
  })

  it('barra o emulador dos testes de tela na hospedagem', () => {
    for (const target of [production, preview]) {
      expect(buildProblems(envFor(PRODUCTION_PROJECT, { ...target, NEXT_PUBLIC_FIREBASE_EMULATOR: '1' }))[0]).toContain('testes de tela')
    }
    expect(buildProblems(envFor('demo-blush', { NEXT_PUBLIC_FIREBASE_EMULATOR: '1' }))).toEqual([])
  })
})

describe('buildProblems', () => {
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
    expect(devWarnings(envFor(LEGACY_PROJECT))[0]).toContain('BANCO REAL')
    expect(devWarnings(envFor('projeto-de-testes'))).toEqual([])
  })

  it('avisa quando falta configurar', () => {
    expect(devWarnings({})).toEqual(['Configure o frontend/.env.local a partir do .env.example.'])
  })
})
