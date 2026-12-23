/** Tema do app: o que a pessoa escolheu neste aparelho e o que isso vira na tela. */
export type Theme = 'light' | 'dark'
/** 'system' segue o celular. É o de quem nunca escolheu, e por isso não fica gravado. */
export type ThemeChoice = Theme | 'system'

export const THEME_KEY = 'theme'
export const SYSTEM_DARK = '(prefers-color-scheme: dark)'

/** Cor da barra do navegador em cada tema: a mesma do fundo das telas */
export const THEME_COLORS: Record<Theme, string> = { light: '#f7f2f4', dark: '#130a0f' }

export function toThemeChoice(saved: string | null): ThemeChoice {
  return saved === 'dark' || saved === 'light' ? saved : 'system'
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): Theme {
  if (choice === 'system') return systemDark ? 'dark' : 'light'
  return choice
}

/**
 * Roda no <head>, antes da primeira pintura, para a tela não piscar. Mesma regra de `resolveTheme`.
 * A cor da barra nasce aqui, e não no `viewport` do Next: mudar uma <meta> do React antes de ele começar criaria outra.
 */
export const themeScript = `(function(){
var t=null;try{t=localStorage.getItem(${JSON.stringify(THEME_KEY)})}catch(e){}
var d=t==='dark'||(t!=='light'&&matchMedia(${JSON.stringify(SYSTEM_DARK)}).matches);
if(d)document.documentElement.classList.add('dark');
var m=document.createElement('meta');m.name='theme-color';m.content=d?${JSON.stringify(THEME_COLORS.dark)}:${JSON.stringify(THEME_COLORS.light)};
document.head.appendChild(m);
})()`
