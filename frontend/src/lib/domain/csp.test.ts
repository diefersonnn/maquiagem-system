import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { buildPolicy, inlineScriptHashes, originOf, protectPage, withPolicy } from './csp'

const hash = (text: string) => `sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}`

describe('originOf', () => {
  it('fica só com a origem', () => {
    expect(originOf('https://cobranca.exemplo.workers.dev/api/')).toBe('https://cobranca.exemplo.workers.dev')
  })
  it('vazio, inválido ou outro protocolo fica de fora', () => {
    expect(originOf(undefined)).toBeNull()
    expect(originOf('  ')).toBeNull()
    expect(originOf('não é endereço')).toBeNull()
    expect(originOf('javascript:alert(1)')).toBeNull()
  })
})

describe('buildPolicy', () => {
  it('libera o emulador só no build dos testes de tela, com projeto demo-', () => {
    expect(buildPolicy({ NEXT_PUBLIC_FIREBASE_EMULATOR: '1', NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'blush-producao' }, [])).not.toContain('127.0.0.1')
    expect(buildPolicy({ NEXT_PUBLIC_FIREBASE_EMULATOR: '1', NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-blush' }, [])).toContain('http://127.0.0.1:9095')
  })

  it('libera o reCAPTCHA só quando o App Check está ligado', () => {
    expect(buildPolicy({}, [])).not.toContain('recaptcha')
    const policy = buildPolicy({ NEXT_PUBLIC_RECAPTCHA_SITE_KEY: 'chave' }, [])
    expect(policy).toMatch(/script-src [^;]*https:\/\/www\.gstatic\.com\/recaptcha\//)
    // O script do Fraud Defense: https://www.google.com/recaptcha/enterprise.js
    expect(policy).toMatch(/script-src [^;]*https:\/\/www\.google\.com\/recaptcha\//)
    expect(policy).toMatch(/frame-src 'self' https:\/\/www\.google\.com\/recaptcha\//)
    expect(policy).toMatch(/connect-src [^;]*https:\/\/content-firebaseappcheck\.googleapis\.com/)
  })

  it('libera o Firebase e os dois servidores, e nada além', () => {
    const policy = buildPolicy({ NEXT_PUBLIC_BILLING_URL: 'https://cobranca.exemplo', NEXT_PUBLIC_PAGES_URL: 'https://paginas.exemplo/' }, [])
    const connect = policy.split('; ').find(d => d.startsWith('connect-src'))
    expect(connect).toBe("connect-src 'self' https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://cobranca.exemplo https://paginas.exemplo https://cloudflareinsights.com/cdn-cgi/rum")
    expect(policy).toContain("img-src 'self' data: blob: https://paginas.exemplo")
    // O arquivo de calendário do iPhone vai num formulário ao servidor das páginas
    expect(policy).toContain("form-action 'self' https://paginas.exemplo")
  })
  it('libera só o script e o envio do Cloudflare Web Analytics', () => {
    const policy = buildPolicy({}, [])
    // A Cloudflare põe <script src="https://static.cloudflareinsights.com/beacon.min.js/v..."> em cada página
    expect(policy).toMatch(/script-src [^;]*https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js\/(?= |;|$)/)
    expect(policy).toMatch(/connect-src [^;]*https:\/\/cloudflareinsights\.com\/cdn-cgi\/rum(?= |;|$)/)
    expect(policy).not.toMatch(/script-src [^;]*https:\/\/static\.cloudflareinsights\.com(?= |;|$)/)
  })
  it('sem servidores, não sobra endereço vazio', () => {
    const policy = buildPolicy({}, [])
    expect(policy).not.toContain('undefined')
    expect(policy).not.toMatch(/ {2}/)
  })
  it('scripts só do próprio site ou com o hash', () => {
    const policy = buildPolicy({}, ['sha256-abc'])
    expect(policy).toContain("script-src 'self' 'sha256-abc'")
    expect(policy).not.toContain('unsafe-eval')
    expect(policy).toContain("object-src 'none'")
    expect(policy).toContain("base-uri 'none'")
  })
})

describe('inlineScriptHashes', () => {
  it('conta os scripts escritos na página e ignora os de arquivo', () => {
    const html = '<script src="/a.js" async=""></script><script>one()</script><script id="x">two()</script><script>one()</script>'
    expect(inlineScriptHashes(html)).toEqual([hash('one()'), hash('two()')])
  })
  it('script vazio não entra', () => {
    expect(inlineScriptHashes('<script></script>')).toEqual([])
  })
})

describe('withPolicy e protectPage', () => {
  it('a meta vem antes de qualquer script', () => {
    const html = withPolicy('<html><head><script>a()</script></head></html>', "default-src 'self'")
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<script'))
  })
  it('rodar duas vezes não duplica a meta', () => {
    const page = '<html><head><script>a()</script></head><body></body></html>'
    const twice = protectPage(protectPage(page, {}), {})
    expect(twice.match(/Content-Security-Policy/g)).toHaveLength(1)
    expect(twice).toContain(hash('a()'))
  })
  it('página sem head é erro, para o build parar', () => {
    expect(() => withPolicy('<p>oi</p>', "default-src 'self'")).toThrow()
  })
})
