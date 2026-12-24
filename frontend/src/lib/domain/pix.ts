/**
 * Pix copia e cola (BR Code estático) com a chave da própria profissional, para pedir o sinal.
 * Sem banco no meio, sem API e sem taxa: o código é montado aqui, no padrão do Banco Central
 * (Manual de Padrões para Iniciação do Pix). Quem confere se o dinheiro caiu é a profissional.
 */
import { normalizeText, onlyDigits } from './text'

export type PixKeyKind = 'cpf' | 'cnpj' | 'telefone' | 'email' | 'aleatoria'

export const PIX_KIND_LABEL: Record<PixKeyKind, string> = {
  cpf: 'CPF', cnpj: 'CNPJ', telefone: 'Celular', email: 'E-mail', aleatoria: 'Chave aleatória',
}

function validCpf(d: string): boolean {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false
  const digit = (len: number) => {
    let sum = 0
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i)
    const r = (sum * 10) % 11
    return r === 10 ? 0 : r
  }
  return digit(9) === Number(d[9]) && digit(10) === Number(d[10])
}

/** Chave como o Pix espera (celular com +55, CPF e CNPJ só números), ou null se não for uma chave. */
export function normalizePixKey(raw: string): { key: string; kind: PixKeyKind } | null {
  const text = raw.trim()
  if (!text) return null
  if (text.includes('@')) {
    const email = text.toLowerCase()
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 77 ? { key: email, kind: 'email' } : null
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text)) return { key: text.toLowerCase(), kind: 'aleatoria' }
  const digits = onlyDigits(text)
  if (text.startsWith('+')) return /^55\d{10,11}$/.test(digits) ? { key: `+${digits}`, kind: 'telefone' } : null
  if (digits.length === 14 && !/[a-z]/i.test(text)) return { key: digits, kind: 'cnpj' }
  if (digits.length === 11 && validCpf(digits)) return { key: digits, kind: 'cpf' }
  if (digits.length === 10 || digits.length === 11) return { key: `+55${digits}`, kind: 'telefone' }
  if (digits.length === 13 && digits.startsWith('55')) return { key: `+${digits}`, kind: 'telefone' }
  return null
}

/** Nome e cidade vão sem acento e em maiúsculas, com o tamanho máximo do padrão (25 e 15). */
export function pixText(text: string, max: number): string {
  return normalizeText(text).toUpperCase().replace(/[^A-Z0-9 ]/g, '').replace(/\s+/g, ' ').trim().slice(0, max).trim()
}

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), em 4 letras hexadecimais maiúsculas. */
export function crc16(text: string): string {
  let crc = 0xffff
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export interface PixInput {
  key: string
  name: string
  city: string
  /** Valor em reais; sem valor, quem paga digita */
  amount?: number | null
  /** Identificador que aparece no extrato (até 25 letras e números); sem ele, *** */
  txid?: string
}

/** Pix copia e cola. A chave já deve vir de normalizePixKey. */
export function pixPayload({ key, name, city, amount, txid }: PixInput): string {
  const id = (txid ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***'
  const body = [
    field('00', '01'),
    field('26', field('00', 'br.gov.bcb.pix') + field('01', key)),
    field('52', '0000'),
    field('53', '986'),
    amount && amount > 0 ? field('54', amount.toFixed(2)) : '',
    field('58', 'BR'),
    field('59', pixText(name, 25) || 'RECEBEDOR'),
    field('60', pixText(city, 15) || 'BRASIL'),
    field('62', field('05', id)),
    '6304',
  ].join('')
  return body + crc16(body)
}

/** Sugestão de sinal: 30% do valor, arredondado para cima em reais inteiros. */
export function suggestedDeposit(value: number): number {
  return value > 0 ? Math.min(value, Math.ceil(value * 0.3)) : 0
}

/** O que fica em Ajustes: a chave já normalizada, o nome de quem recebe e a cidade. */
export interface PixSettings { key: string; kind: PixKeyKind; name: string; city: string }

/** Lê o que foi gravado em settings (JSON). Qualquer coisa estranha vale como "sem Pix". */
export function parsePixSettings(raw: string | undefined): PixSettings | null {
  if (!raw?.trim()) return null
  try {
    const data = JSON.parse(raw) as Partial<PixSettings>
    const key = normalizePixKey(String(data.key ?? ''))
    const name = String(data.name ?? '').trim()
    const city = String(data.city ?? '').trim()
    return key && pixText(name, 25) && pixText(city, 15) ? { ...key, name, city } : null
  } catch {
    return null
  }
}

/** Mensagem do sinal: texto curto e o código sozinho na última linha, para copiar fácil. */
export function depositMessage(info: { firstName: string; serviceName: string; when: string; time: string; amount: string; code: string }): string {
  return `Oi, ${info.firstName}! Para garantir seu horário de ${info.serviceName} ${info.when}, às ${info.time}, o sinal é de ${info.amount}. `
    + `É só pagar pelo Pix copia e cola abaixo e me mandar o comprovante.\n\n${info.code}`
}
