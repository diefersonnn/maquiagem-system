'use client'

import type { Client } from '@/types'
import { getClientContact } from '@/lib/contact'
import { facebookSearchLink, instagramDmLink, whatsappLink } from '@/lib/domain/messages'
import { useToast } from '@/app/providers'
import { cn } from '@/lib/utils'
import { CONTACT_ICONS } from './ContactField'

const LABELS = { whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook' }

/**
 * Abre a conversa com a mensagem pronta. WhatsApp: pelo link wa.me, já com o texto.
 * Instagram e Facebook não aceitam texto no link: a mensagem é copiada para colar na conversa.
 */
export default function MessageButton({
  client, message, label, className, variant = 'soft',
}: {
  client: Client | null
  message?: string
  label?: string
  className?: string
  variant?: 'soft' | 'primary' | 'outline'
}) {
  const { addToast } = useToast()
  const { type, value } = getClientContact(client)
  const Icon = CONTACT_ICONS[type]
  const text = label ?? LABELS[type]
  const cls = cn(variant === 'primary' ? 'btn-primary' : variant === 'outline' ? 'btn-outline' : 'btn-soft', className)

  if (!client || !value) {
    return (
      <button type="button" className={cls} disabled title="Cliente sem contato cadastrado">
        <Icon size={18} /> {text}
      </button>
    )
  }

  if (type === 'whatsapp') {
    const href = whatsappLink(value, message)
    if (!href) {
      return (
        <button type="button" className={cls} onClick={() => addToast('warning', 'O número está incompleto. Corrija o cadastro com o DDD.')}>
          <Icon size={18} /> {text}
        </button>
      )
    }
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
        <Icon size={18} /> {text}
      </a>
    )
  }

  const href = type === 'instagram' ? instagramDmLink(value) : facebookSearchLink(value)
  return (
    <button
      type="button"
      className={cls}
      onClick={() => {
        if (message) {
          navigator.clipboard?.writeText(message).then(
            () => addToast('info', 'Mensagem copiada. É só colar na conversa.'),
            () => { /* sem permissão de copiar: abre a conversa mesmo assim */ },
          )
        }
        if (href) window.open(href, '_blank', 'noopener,noreferrer')
      }}
    >
      <Icon size={18} /> {text}
    </button>
  )
}
