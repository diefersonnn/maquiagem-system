/**
 * Contato do cliente: WhatsApp, Instagram ou Facebook.
 * Funções puras (sem acesso ao banco), usadas pelos formulários e pelas telas que exibem o contato.
 *
 * Cadastros antigos têm só "phone" (sem contactType): são tratados como WhatsApp, sem migração.
 */
import type { ContactType } from '@/types'

export interface ContactTypeOption {
  value: ContactType
  label: string
  placeholder: string
  /** Mesmo formato usado no atributo "pattern" do input e em isContactValid */
  pattern: string
  hint: string
  inputMode: 'tel' | 'text'
}

export const CONTACT_TYPES: ContactTypeOption[] = [
  {
    value: 'whatsapp', label: 'WhatsApp', placeholder: '(11) 99999-9999',
    pattern: '\\(\\d{2}\\) \\d{4,5}-\\d{4}', hint: 'Informe o número com DDD, ex.: (11) 99999-9999', inputMode: 'tel',
  },
  {
    value: 'instagram', label: 'Instagram', placeholder: '@usuario',
    pattern: '@[a-z0-9._]{1,30}', hint: 'Informe o @ do Instagram, ex.: @maria.silva', inputMode: 'text',
  },
  {
    value: 'facebook', label: 'Facebook', placeholder: 'Nome no Facebook',
    pattern: '.*\\S.*', hint: 'Informe o nome como aparece no Facebook', inputMode: 'text',
  },
]

export function getContactOption(type: ContactType): ContactTypeOption {
  return CONTACT_TYPES.find(o => o.value === type) ?? CONTACT_TYPES[0]
}

/** Máscara progressiva: (11) 9999-9999 ou (11) 99999-9999. Aceita número colado com +55. */
export function maskPhone(raw: string): string {
  let digits = raw.replace(/\D/g, '')
  if (digits.length > 11 && digits.startsWith('55')) digits = digits.slice(2)
  digits = digits.slice(0, 11)
  if (digits.length <= 2) return digits
  const rest = digits.slice(2)
  const split = digits.length <= 10 ? 4 : 5
  const first = rest.slice(0, split)
  const second = rest.slice(split)
  return `(${digits.slice(0, 2)}) ${first}${second ? `-${second}` : ''}`
}

/** "@Maria.Make", "maria make" ou o link do perfil viram "@maria.make". */
export function normalizeInstagram(raw: string): string {
  const fromUrl = raw.match(/instagram\.com\/([^/?#\s]+)/i)
  const handle = (fromUrl ? fromUrl[1] : raw).toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 30)
  if (!handle) return raw.trim().startsWith('@') ? '@' : ''
  return `@${handle}`
}

/** Formata o que está sendo digitado, de acordo com o sistema escolhido. */
export function formatContactInput(type: ContactType, raw: string): string {
  if (type === 'whatsapp') return maskPhone(raw)
  if (type === 'instagram') return normalizeInstagram(raw)
  return raw.replace(/^\s+/, '').slice(0, 100)
}

export function isContactValid(type: ContactType, value: string): boolean {
  return new RegExp(`^(?:${getContactOption(type).pattern})$`).test(value)
}

export interface ContactSource {
  contactType?: ContactType | string | null
  phone?: string | null
  instagram?: string | null
  facebook?: string | null
}

/** Qual é o contato do cliente (cadastros antigos, sem contactType, são WhatsApp). */
export function getClientContact(client?: ContactSource | null): { type: ContactType; value: string } {
  const type: ContactType = client?.contactType === 'instagram' || client?.contactType === 'facebook'
    ? client.contactType
    : 'whatsapp'
  const value = type === 'instagram' ? client?.instagram : type === 'facebook' ? client?.facebook : client?.phone
  return { type, value: value || '' }
}

/** Texto curto para lugares sem ícone (listas de seleção, busca). */
export function formatContactText(client?: ContactSource | null): string {
  const { type, value } = getClientContact(client)
  if (!value) return ''
  return type === 'facebook' ? `Facebook: ${value}` : value
}

/** Campos a gravar: só o sistema escolhido fica preenchido; os outros ficam vazios. */
export function contactToFields(type: ContactType, value: string) {
  const v = value.trim()
  return {
    contactType: type,
    phone: type === 'whatsapp' ? v : '',
    instagram: type === 'instagram' ? v : '',
    facebook: type === 'facebook' ? v.replace(/\s+/g, ' ') : '',
  }
}
