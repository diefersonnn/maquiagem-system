/**
 * Versão dos termos de uso e da política de privacidade, que ficam em site/textos.
 * Mudou o sentido de um dos textos? Troque pela data de hoje: ela aparece nas duas páginas e é
 * gravada no cadastro de quem aceita.
 *
 * A página de apresentação (pasta site/) também usa este arquivo: não importe nada aqui.
 */
export const TERMS_VERSION = '2026-12-23'

/** A pessoa leu uma versão anterior (ou nenhuma registrada) e precisa ver a faixa dos termos novos. */
export function termsOutdated(accepted: string | null | undefined): boolean {
  return !accepted || accepted < TERMS_VERSION
}

/** "2026-12-23" vira "23/12/2026". */
export function termsDate(version: string = TERMS_VERSION): string {
  const [year, month, day] = version.split('-')
  return `${day}/${month}/${year}`
}
