/** Entrega o arquivo de calendário (.ics) ao celular. */
import { downloadText } from './backup'
import { serverUrl } from './server'

const PAGES_URL = serverUrl(process.env.NEXT_PUBLIC_PAGES_URL)

/** iPhone e iPad (o iPad se apresenta como Mac, mas tem toque). */
export function isApple(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): boolean {
  return /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)
}

/**
 * No Android e no computador, baixa o arquivo e o calendário abre ao tocar nele.
 * No iPhone, o app instalado na tela inicial não passa ao Calendário um arquivo feito no aparelho:
 * o arquivo vai num formulário ao servidor das páginas, que devolve como calendário, e o iPhone
 * mostra "Adicionar todos". Nada fica guardado no servidor.
 */
export function openCalendarFile(fileName: string, ics: string) {
  if (!PAGES_URL || !isApple(navigator)) {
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
