/**
 * CSV para abrir no Excel em português: separador ";" e vírgula decimal.
 * O arquivo é gravado com BOM (ver downloadCsv) para o Excel reconhecer os acentos.
 */
import { safeMoney } from './money'

export type CsvValue = string | number | null | undefined

export function csvCell(value: CsvValue, sep = ';'): string {
  if (value == null) return ''
  let s = String(value)
  // Evita que um texto como "=SOMA(...)" vire fórmula ao abrir a planilha
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /["\r\n]/.test(s) || s.includes(sep) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: CsvValue[][], sep = ';'): string {
  return rows.map(row => row.map(v => csvCell(v, sep)).join(sep)).join('\r\n')
}

/** 1234.5 → "1234,50" */
export function moneyCsv(n: number): string {
  return safeMoney(n).toFixed(2).replace('.', ',')
}
