import { plural } from './text'

/** Texto da faixa de sem internet. Com internet, nada (as alterações sobem sozinhas). */
export function offlineText(online: boolean, pending: number): string | null {
  if (online) return null
  if (pending <= 0) return 'Sem internet. Pode continuar: o que você salvar fica no aparelho.'
  return `Sem internet · ${plural(pending, 'alteração esperando', 'alterações esperando')} para ir à nuvem`
}
