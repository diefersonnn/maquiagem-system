/**
 * Importar contatos de um arquivo do celular (.vcf) ou de uma planilha (.csv). Funções puras.
 *
 * Só entra quem tem nome e celular com DDD. Quem já está cadastrado (mesmo número) ou aparece
 * repetido no arquivo fica de fora. O aniversário vem junto quando o arquivo tem.
 */
import type { Client } from '@/types'
import { isContactValid, maskPhone } from '../contact'
import { parseBirthday, toBirthday } from './clients'

export interface ImportRow {
  firstName: string
  lastName: string
  /** Já no formato do app: (11) 99999-9999 */
  phone: string
  /** 'MM-DD' ou '' */
  birthday: string
}

export interface ImportPlan {
  add: ImportRow[]
  /** Já cadastrados (mesmo número) ou repetidos no arquivo */
  duplicates: number
  /** Sem nome ou sem celular com DDD */
  invalid: number
  /** Passou do limite: só os primeiros entram */
  overLimit: number
}

export const IMPORT_MAX = 2000

// ─── Nome, telefone e aniversário ───────────────────────────────────────────

function cleanName(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, 60)
}

/** "Ana Paula Souza" → Ana / Paula Souza */
export function splitName(full: string): { firstName: string; lastName: string } {
  const parts = cleanName(full).split(' ').filter(Boolean)
  return { firstName: parts[0] ?? '', lastName: parts.slice(1).join(' ') }
}

/** DDDs que existem no Brasil (Anatel). Um número com outro DDD não é de ninguém aqui. */
const DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69,
  71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
])

/**
 * Celular do arquivo no formato do app, ou null (fixo, sem DDD, DDD que não existe, estrangeiro).
 * Aceita +55, 0055 e o 0 da discagem antiga na frente ("011 98765-4321").
 */
export function importPhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.length > 11 && digits.startsWith('55')) digits = digits.slice(2)
  if (digits.length === 12 && digits.startsWith('0')) digits = digits.slice(1) // 0 + DDD + celular
  // Celular: DDD + 9 + oito números
  if (digits.length !== 11 || digits[2] !== '9' || !DDDS.has(Number(digits.slice(0, 2)))) return null
  const phone = maskPhone(digits)
  return isContactValid('whatsapp', phone) ? phone : null
}

/** "1990-03-25", "--0325", "25/03/1990", "25/03" → "03-25". */
export function importBirthday(raw: string): string {
  const v = raw.trim()
  let m = /^(?:\d{4}|--)-?(\d{2})-?(\d{2})/.exec(v)
  let day: number, month: number
  if (m) { month = Number(m[1]); day = Number(m[2]) } else {
    m = /^(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?$/.exec(v)
    if (!m) return ''
    day = Number(m[1]); month = Number(m[2])
  }
  const b = toBirthday(day, month)
  return parseBirthday(b) ? b : ''
}

// ─── vCard (.vcf), o que o celular exporta ──────────────────────────────────

function decodeQuotedPrintable(value: string): string {
  const bytes: number[] = []
  const text = value.replace(/=\r?\n/g, '')
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '=' && /^[0-9A-F]{2}$/i.test(text.slice(i + 1, i + 3))) {
      bytes.push(parseInt(text.slice(i + 1, i + 3), 16))
      i += 2
    } else {
      bytes.push(...new TextEncoder().encode(text[i]))
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes))
}

function unescapeVcard(value: string): string {
  return value.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1')
}

/** Divide um valor vCard por ";" sem quebrar no "\;". */
function splitParts(value: string): string[] {
  return value.split(/(?<!\\);/).map(p => unescapeVcard(p).trim())
}

export function parseVcf(text: string): ImportRow[] {
  // Junta as linhas dobradas (começam com espaço) e as de quoted-printable que terminam com "="
  const lines: string[] = []
  for (const l of text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n')) {
    const prev = lines[lines.length - 1]
    if (prev !== undefined && prev.endsWith('=') && /ENCODING=QUOTED-PRINTABLE/i.test(prev.slice(0, prev.indexOf(':')))) {
      lines[lines.length - 1] = prev.slice(0, -1) + l
    } else lines.push(l)
  }
  const rows: ImportRow[] = []
  let card: { fn: string; n: string[]; phones: { value: string; cell: boolean }[]; bday: string } | null = null

  for (const line of lines) {
    const colon = line.indexOf(':')
    if (colon < 0) continue
    const head = line.slice(0, colon)
    let value = line.slice(colon + 1)
    const [rawName, ...params] = head.split(';')
    const name = rawName.replace(/^item\d+\./i, '').toUpperCase()
    if (params.some(p => /ENCODING=QUOTED-PRINTABLE/i.test(p))) value = decodeQuotedPrintable(value)

    if (name === 'BEGIN' && /vcard/i.test(value)) card = { fn: '', n: [], phones: [], bday: '' }
    else if (!card) continue
    else if (name === 'FN') card.fn = unescapeVcard(value)
    else if (name === 'N') card.n = splitParts(value)
    else if (name === 'TEL') card.phones.push({ value, cell: params.some(p => /CELL|MOBILE|WHATSAPP/i.test(p)) })
    else if (name === 'BDAY') card.bday = value
    else if (name === 'END' && /vcard/i.test(value)) {
      const [last = '', first = '', middle = ''] = card.n
      const named = first || last
        ? { firstName: cleanName(first || last), lastName: cleanName([middle, first ? last : ''].filter(Boolean).join(' ')) }
        : splitName(card.fn)
      const phone = [...card.phones.filter(p => p.cell), ...card.phones].map(p => importPhone(p.value)).find(Boolean) ?? ''
      rows.push({ ...named, phone, birthday: importBirthday(card.bday) })
      card = null
    }
  }
  return rows
}

// ─── CSV (Google Contatos, Outlook ou planilha própria) ─────────────────────

/** Lê CSV com aspas; o separador é o que mais aparece na primeira linha (vírgula ou ponto e vírgula). */
export function parseCsvRows(text: string): string[][] {
  const body = text.replace(/^\uFEFF/, '')
  const firstLine = body.split(/\r?\n/, 1)[0] ?? ''
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]
    if (quoted) {
      if (ch === '"' && body[i + 1] === '"') { cell += '"'; i++ } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) { row.push(cell); cell = '' } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && body[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += ch
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.filter(r => r.some(c => c.trim()))
}

const norm = (h: string) => h.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

const COLUMNS = {
  full: ['name', 'nome completo', 'display name', 'nome'],
  first: ['first name', 'given name', 'primeiro nome', 'nome proprio'],
  middle: ['middle name', 'additional name', 'nome do meio'],
  last: ['last name', 'family name', 'sobrenome'],
  phone: ['mobile phone', 'celular', 'whatsapp', 'telefone celular', 'phone 1 - value', 'telefone', 'phone', 'primary phone', 'home phone', 'business phone'],
  birthday: ['birthday', 'aniversario', 'data de nascimento', 'nascimento'],
}

function findColumn(headers: string[], names: string[]): number {
  for (const n of names) {
    const i = headers.indexOf(n)
    if (i >= 0) return i
  }
  return -1
}

export function parseCsvContacts(text: string): ImportRow[] {
  const [header, ...data] = parseCsvRows(text)
  if (!header) return []
  const h = header.map(norm)
  const col = Object.fromEntries(Object.entries(COLUMNS).map(([k, names]) => [k, findColumn(h, names)])) as Record<keyof typeof COLUMNS, number>
  // Telefones extras do Google ("Phone 2 - Value"...) entram se o primeiro não servir
  const phoneCols = [col.phone, ...h.map((x, i) => (/^phone \d+ - value$/.test(x) ? i : -1))].filter(i => i >= 0)
  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '')

  return data.map(r => {
    const first = get(r, col.first)
    const named = first || get(r, col.last)
      ? { firstName: cleanName(first || get(r, col.last)), lastName: cleanName([get(r, col.middle), first ? get(r, col.last) : ''].filter(Boolean).join(' ')) }
      : splitName(get(r, col.full))
    const phone = phoneCols.flatMap(i => get(r, i).split(':::')).map(importPhone).find(Boolean) ?? ''
    return { ...named, phone, birthday: importBirthday(get(r, col.birthday)) }
  })
}

/** Escolhe o leitor pelo conteúdo do arquivo. */
export function parseContactsFile(text: string): ImportRow[] {
  return /BEGIN:VCARD/i.test(text) ? parseVcf(text) : parseCsvContacts(text)
}

// ─── O que vai entrar ───────────────────────────────────────────────────────

export function planImport(rows: ImportRow[], existing: Pick<Client, 'phone'>[]): ImportPlan {
  const known = new Set(existing.map(c => c.phone).filter(Boolean))
  const add: ImportRow[] = []
  let duplicates = 0, invalid = 0
  for (const r of rows) {
    if (!r.firstName || !r.phone) { invalid++; continue }
    if (known.has(r.phone)) { duplicates++; continue }
    known.add(r.phone)
    add.push(r)
  }
  return { add: add.slice(0, IMPORT_MAX), duplicates, invalid, overLimit: Math.max(0, add.length - IMPORT_MAX) }
}
