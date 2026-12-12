import type { Client, ContactType } from '@/types'
import { onlyDigits } from '@/lib/domain/text'

/** DDD + número, sem o 55 do país. */
function phoneKey(value: string): string {
  const digits = onlyDigits(value)
  return (digits.length === 12 || digits.length === 13) && digits.startsWith('55') ? digits.slice(2) : digits
}

/**
 * Outra cliente com o mesmo WhatsApp (comparando só os dígitos) ou o mesmo @ do Instagram.
 * Nome do Facebook não é único, então não conta. Feito na memória, sem leitura extra no banco.
 */
export function findDuplicate(clients: Client[], type: ContactType, value: string, ignoreId?: string): Client | null {
  if (type === 'facebook' || !value.trim()) return null
  if (type === 'whatsapp') {
    const key = phoneKey(value)
    if (key.length < 10) return null
    return clients.find(c => c.id !== ignoreId && phoneKey(c.phone ?? '') === key) ?? null
  }
  const handle = value.trim().toLowerCase()
  return clients.find(c => c.id !== ignoreId && (c.instagram ?? '').toLowerCase() === handle) ?? null
}
