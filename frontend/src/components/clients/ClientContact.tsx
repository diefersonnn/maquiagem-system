import { getClientContact, getContactOption, type ContactSource } from '@/lib/contact'
import { cn } from '@/lib/utils'
import { CONTACT_ICONS } from './ContactField'

/** Contato da cliente com o ícone do sistema (WhatsApp, Instagram ou Facebook). */
export default function ClientContact({
  client,
  className = '',
  iconSize = 15,
}: {
  client?: ContactSource | null
  className?: string
  iconSize?: number
}) {
  const { type, value } = getClientContact(client)
  if (!value) return <span className={cn('text-muted', className)}>Sem contato</span>
  const Icon = CONTACT_ICONS[type]

  return (
    <span className={cn('inline-flex items-center gap-1.5 min-w-0 max-w-full', className)} title={getContactOption(type).label}>
      <Icon size={iconSize} className="shrink-0 opacity-70" aria-hidden />
      <span className="truncate">{value}</span>
    </span>
  )
}
