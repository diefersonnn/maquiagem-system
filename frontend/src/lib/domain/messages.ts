/**
 * Mensagens prontas e links de WhatsApp, Instagram e Facebook. Funções puras.
 * Os textos padrão mudam com o tipo do espaço (tenantType.ts).
 * O WhatsApp abre pelo link wa.me com o texto preenchido: sem API e sem custo.
 */
import { differenceInCalendarDays, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { normalizeText, onlyDigits } from './text'

/** Chaves dos documentos da coleção "settings". */
export const SETTING_KEYS = {
  interval: 'appointment_interval_minutes',
  reminder: 'whatsapp_reminder_template',
  winBack: 'whatsapp_winback_template',
  birthday: 'whatsapp_birthday_template',
  workingHours: 'working_hours',
  publicTimes: 'public_page_times',
  pix: 'pix_sinal',
  pageBooking: 'public_page_booking',
} as const

export const DEFAULT_INTERVAL_MINUTES = 45

export const TEMPLATE_FIELDS: { key: string; label: string }[] = [
  { key: '{nome}', label: 'primeiro nome' },
  { key: '{servico}', label: 'serviço marcado' },
  { key: '{quando}', label: '“hoje”, “amanhã” ou a data' },
  { key: '{hora}', label: 'horário' },
]

/** Troca {nome}, {servico} etc. Aceita {serviço} com acento. Campos desconhecidos ficam como estão. */
export function fillTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{([^{}\s]+)\}/g, (match, key: string) => {
    const k = normalizeText(key)
    return k in vars ? vars[k] : match
  })
}

/** "hoje", "amanhã" ou "no dia 19/12 (sábado)" */
export function whenLabel(date: Date, now: Date): string {
  const diff = differenceInCalendarDays(date, now)
  if (diff === 0) return 'hoje'
  if (diff === 1) return 'amanhã'
  return `no dia ${format(date, 'dd/MM')} (${format(date, 'EEEE', { locale: ptBR })})`
}

export function appointmentMessage(
  template: string,
  info: { firstName: string; serviceName: string; date: Date; now: Date },
): string {
  return fillTemplate(template, {
    nome: info.firstName,
    servico: info.serviceName,
    quando: whenLabel(info.date, info.now),
    hora: format(info.date, 'HH:mm'),
    data: format(info.date, 'dd/MM'),
  })
}

/** Número no formato do wa.me (55 + DDD + número), ou null se o telefone estiver incompleto. */
export function whatsappNumber(phone: string | null | undefined): string | null {
  const digits = onlyDigits(phone ?? '')
  if (digits.length === 10 || digits.length === 11) return `55${digits}`
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) return digits
  return null
}

export function whatsappLink(phone: string | null | undefined, text?: string): string | null {
  const number = whatsappNumber(phone)
  if (!number) return null
  return `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}

function handleOf(instagram: string | null | undefined): string {
  return (instagram ?? '').trim().replace(/^@/, '')
}

export function instagramProfileLink(instagram: string | null | undefined): string | null {
  const h = handleOf(instagram)
  return h ? `https://instagram.com/${encodeURIComponent(h)}` : null
}

/** Abre a conversa no Direct (o texto não pode ir junto: o app copia antes). */
export function instagramDmLink(instagram: string | null | undefined): string | null {
  const h = handleOf(instagram)
  return h ? `https://ig.me/m/${encodeURIComponent(h)}` : null
}

export function facebookSearchLink(name: string | null | undefined): string | null {
  const n = (name ?? '').trim()
  return n ? `https://www.facebook.com/search/people/?q=${encodeURIComponent(n)}` : null
}

/**
 * Pergunta pronta para pedir à cliente a autorização de anotar as alergias (dado de saúde, art. 11 da LGPD):
 * diz o que vai ser anotado, para quê, e que ela pode pedir para apagar.
 */
export function healthConsentMessage(firstName: string, allergies: string): string {
  const name = firstName.trim()
  const what = allergies.trim().replace(/\s+/g, ' ')
  return `Oi${name ? `, ${name}` : ''}! Para cuidar bem de você no atendimento, posso anotar no meu cadastro que você tem ` +
    `alergia${what ? ` a ${what}` : ''}? Fica só comigo, e você pode pedir para apagar quando quiser.`
}
