import { describe, expect, it } from 'vitest'
import { resolveTheme, THEME_COLORS, themeScript, toThemeChoice } from './theme'

/** Roda o script do <head> num aparelho de mentira e diz o tema e a cor da barra. */
function open(saved: string | null, systemDark: boolean, blocked = false) {
  const classes = new Set<string>()
  const meta = { name: '', content: '' }
  const storage = { getItem: () => { if (blocked) throw new Error('bloqueado'); return saved } }
  const document = {
    documentElement: { classList: { add: (c: string) => classes.add(c) } },
    createElement: () => meta,
    head: { appendChild: () => {} },
  }
  new Function('localStorage', 'matchMedia', 'document', themeScript)(storage, () => ({ matches: systemDark }), document)
  return { theme: classes.has('dark') ? 'dark' : 'light', bar: meta.content }
}

describe('tema', () => {
  it('quem nunca escolheu segue o celular; quem escolheu fica com a escolha', () => {
    expect(resolveTheme(toThemeChoice(null), true)).toBe('dark')
    expect(resolveTheme(toThemeChoice(null), false)).toBe('light')
    expect(resolveTheme(toThemeChoice('light'), true)).toBe('light')
    expect(resolveTheme(toThemeChoice('dark'), false)).toBe('dark')
    expect(toThemeChoice('outra coisa')).toBe('system')
  })

  it('o script antes da pintura chega ao mesmo tema, com a barra na cor certa', () => {
    for (const saved of [null, 'light', 'dark', 'outra coisa']) {
      for (const systemDark of [true, false]) {
        const theme = resolveTheme(toThemeChoice(saved), systemDark)
        expect(open(saved, systemDark)).toEqual({ theme, bar: THEME_COLORS[theme] })
      }
    }
  })

  it('sem acesso ao que está salvo, segue o celular', () => {
    expect(open('light', true, true).theme).toBe('dark')
  })
})
