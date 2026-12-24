/** Textos e conferências do segundo fator (app autenticador), sem o Firebase, para testar. */

/** Código de 6 números do app autenticador, aceitando espaços no meio (como os apps mostram: 123 456). */
export function cleanCode(text: string): string | null {
  const digits = text.replace(/\s/g, '')
  return /^\d{6}$/.test(digits) ? digits : null
}

/** A chave em grupos de 4, para digitar no app sem se perder. */
export function groupKey(key: string): string {
  return key.replace(/\s/g, '').match(/.{1,4}/g)?.join(' ') ?? ''
}

/** Erros do Firebase no cadastro e no uso do código, em português. null: não é deste assunto. */
export function secondFactorError(code: string | undefined): string | null {
  switch (code) {
    case 'auth/invalid-verification-code': return 'Código errado ou vencido. Confira o app e digite o código que aparece agora.'
    case 'auth/missing-code': return 'Digite os 6 números do app autenticador.'
    case 'auth/unverified-email': return 'Confirme o e-mail desta conta antes de ligar o app autenticador.'
    case 'auth/operation-not-allowed': return 'O app autenticador ainda não foi ligado no Firebase. Veja o README, em "Segundo fator".'
    case 'auth/requires-recent-login': return 'Por segurança, saia e entre de novo, e então ligue o app autenticador.'
    case 'auth/invalid-credential':
    case 'auth/wrong-password': return 'Senha incorreta.'
    case 'auth/totp-challenge-timeout': return 'Demorou demais. Comece de novo.'
    default: return null
  }
}
