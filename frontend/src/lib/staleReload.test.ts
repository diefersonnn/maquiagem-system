import { describe, expect, it } from 'vitest'
import { OPENING_MS, RELOAD_KEY, RELOAD_LIMIT, RELOAD_WINDOW_MS, staleReloadScript } from './staleReload'

type Listener = (e: unknown) => void

function page({ now = 1_000, clock = 1_700_000_000_000, stored = null as string | null } = {}) {
  const listeners: Record<string, Listener> = {}
  const storage = new Map<string, string>(stored ? [[RELOAD_KEY, stored]] : [])
  const state = { reloads: 0, now, clock }
  const win = {}
  const run = new Function('addEventListener', 'window', 'performance', 'sessionStorage', 'location', 'Date', staleReloadScript)
  run(
    (type: string, fn: Listener) => { listeners[type] = fn },
    win,
    { now: () => state.now },
    { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) },
    { reload: () => { state.reloads++ } },
    { now: () => state.clock },
  )
  return {
    state,
    storage,
    failScript: (src: string) => listeners.error({ target: { src } }),
    failWindow: () => listeners.error({ target: win }),
    reject: (reason: unknown) => listeners.unhandledrejection({ reason }),
  }
}

describe('recarregar quando falta um arquivo da versão anterior', () => {
  it('recarrega se um arquivo do build falha enquanto a página abre', () => {
    const p = page()
    p.failScript('https://app.meubrush.com.br/_next/static/chunks/abc.js')
    expect(p.state.reloads).toBe(1)
  })

  it('não recarrega por arquivos de fora do build nem por erros comuns', () => {
    const p = page()
    p.failScript('https://www.gstatic.com/recaptcha/api.js')
    p.failWindow()
    p.reject(new Error('Missing or insufficient permissions.'))
    expect(p.state.reloads).toBe(0)
  })

  it('recarrega quando o carregamento de um pedaço do app falha', () => {
    const err = new Error('Loading chunk 123 failed.')
    err.name = 'ChunkLoadError'
    const p = page()
    p.reject(err)
    expect(p.state.reloads).toBe(1)
  })

  it('não recarrega depois que a página já abriu, para não perder o que está sendo digitado', () => {
    const p = page({ now: OPENING_MS + 1 })
    p.failScript('/_next/static/chunks/abc.js')
    expect(p.state.reloads).toBe(0)
  })

  it(`para depois de ${RELOAD_LIMIT} tentativas em poucos minutos`, () => {
    const clock = 1_700_000_000_000
    const p = page({ clock, stored: JSON.stringify([clock - 60_000, clock - 30_000]) })
    p.failScript('/_next/static/chunks/abc.js')
    expect(p.state.reloads).toBe(0)
  })

  it('volta a tentar depois que as tentativas antigas vencem', () => {
    const clock = 1_700_000_000_000
    const p = page({ clock, stored: JSON.stringify([clock - RELOAD_WINDOW_MS - 1, clock - RELOAD_WINDOW_MS - 2]) })
    p.failScript('/_next/static/chunks/abc.js')
    expect(p.state.reloads).toBe(1)
    expect(JSON.parse(p.storage.get(RELOAD_KEY)!)).toEqual([clock])
  })

  it('sem acesso ao armazenamento da aba, não recarrega (evita ciclo)', () => {
    const listeners: Record<string, Listener> = {}
    let reloads = 0
    new Function('addEventListener', 'window', 'performance', 'sessionStorage', 'location', staleReloadScript)(
      (type: string, fn: Listener) => { listeners[type] = fn },
      {},
      { now: () => 0 },
      { getItem: () => { throw new Error('bloqueado') }, setItem: () => undefined },
      { reload: () => { reloads++ } },
    )
    listeners.error({ target: { src: '/_next/static/chunks/abc.js' } })
    expect(reloads).toBe(0)
  })
})
