/**
 * Como instalar o Blush na tela inicial, conforme o aparelho. Função pura: o navegador
 * entra só pelo userAgent e por duas perguntas (já instalado, o Chrome ofereceu instalar).
 */
export type InstallGuide =
  /** Já aberto como app instalado */
  | 'installed'
  /** O navegador ofereceu (beforeinstallprompt): um botão basta */
  | 'prompt'
  /** iPhone e iPad: Compartilhar › Adicionar à Tela de Início */
  | 'ios'
  /** Navegador de dentro do Instagram, Facebook etc.: não instala, precisa abrir no navegador */
  | 'inapp'
  /** Android sem a oferta do navegador: pelo menu ⋮ */
  | 'android'
  /** Computador sem a oferta: pelo ícone na barra de endereço ou pelo menu */
  | 'desktop'

export function installGuide(userAgent: string, installed: boolean, canPrompt: boolean): InstallGuide {
  if (installed) return 'installed'
  if (/Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly/i.test(userAgent)) return 'inapp'
  if (canPrompt) return 'prompt'
  // iPadOS se apresenta como Mac: o toque denuncia, mas aqui só temos o texto
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'ios'
  if (/Android/.test(userAgent)) return 'android'
  return 'desktop'
}
