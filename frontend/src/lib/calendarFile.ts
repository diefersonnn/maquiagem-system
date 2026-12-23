/** Entrega o arquivo de calendário (.ics) ao celular. */
import { downloadText } from './backup'
import { serverUrl } from './server'

const PAGES_URL = serverUrl(process.env.NEXT_PUBLIC_PAGES_URL)

/** iPhone e iPad (o iPad se apresenta como Mac, mas tem toque). */
export function isApple(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): boolean {
  return /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)
}

/** Aberto pelo ícone da tela inicial, sem a barra do Safari. */
export function isInstalledApp(win: Pick<Window, 'matchMedia'> & { navigator: Navigator & { standalone?: boolean } }): boolean {
  return win.navigator.standalone === true || win.matchMedia('(display-mode: standalone)').matches
}

/** Arquivo pronto para o menu de compartilhar, ou null se o aparelho não aceita. */
export function shareableCalendar(fileName: string, ics: string, nav: Pick<Navigator, 'canShare'>): File | null {
  if (typeof File === 'undefined' || typeof nav.canShare !== 'function') return null
  const file = new File([ics], fileName, { type: 'text/calendar' })
  try {
    return nav.canShare({ files: [file] }) ? file : null
  } catch {
    return null
  }
}

/**
 * No Android e no computador, baixa o arquivo e o calendário abre ao tocar nele.
 * No iPhone, no app instalado na tela inicial, a janela que abre por cima não mostra calendário
 * (fica em branco): o arquivo vai pelo menu de compartilhar, que o passa ao Calendário.
 * No Safari do iPhone, o arquivo vai num formulário ao servidor das páginas, que devolve como
 * calendário, e o iPhone mostra "Adicionar todos". Nada fica guardado no servidor.
 */
export function openCalendarFile(fileName: string, ics: string) {
  if (!isApple(navigator)) {
    downloadText(fileName, ics, 'text/calendar;charset=utf-8')
    return
  }
  if (isInstalledApp(window)) {
    const file = shareableCalendar(fileName, ics, navigator)
    if (file) {
      // Fechar o menu sem escolher não é erro
      navigator.share({ files: [file] }).catch(() => {})
      return
    }
  }
  if (!PAGES_URL) {
    downloadText(fileName, ics, 'text/calendar;charset=utf-8')
    return
  }
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = `${PAGES_URL}/api/agenda.ics`
  form.target = '_blank'
  form.acceptCharset = 'utf-8'
  form.style.display = 'none'
  const field = document.createElement('textarea')
  field.name = 'ics'
  field.value = ics
  form.appendChild(field)
  document.body.appendChild(form)
  form.submit()
  form.remove()
}
