/** Valores em reais. Funções puras. */

export function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/** Número finito e não negativo: o único tipo de valor que pode ir para o banco. */
export function isValidMoney(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0
}

/**
 * Lê o que foi digitado: "150", "150,50", "R$ 1.234,56" ou "150.50".
 * Devolve null se estiver vazio, inválido ou negativo (nunca NaN).
 */
export function parseMoney(input: string | number | null | undefined): number | null {
  if (typeof input === 'number') return isValidMoney(input) ? round2(input) : null
  if (input == null) return null
  let s = String(input).trim().replace(/^R\$/i, '').replace(/\s/g, '')
  if (!s) return null
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '') // "1.234" é milhar
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null
  const n = Number(s)
  return isValidMoney(n) ? round2(n) : null
}

/** Para preencher um campo de valor: 150 → "150", 150.5 → "150,50" */
export function moneyInput(n: number | null | undefined): string {
  if (!isValidMoney(n)) return ''
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',')
}

/** Garante número para somas: undefined, NaN e negativos contam como 0. */
export function safeMoney(n: unknown): number {
  return isValidMoney(n) ? n : 0
}
