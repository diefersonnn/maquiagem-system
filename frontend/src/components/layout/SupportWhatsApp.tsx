import { MessageCircle } from 'lucide-react'
import { whatsappLink } from '@/lib/domain/messages'
import { SUPPORT_WHATSAPP } from '@/lib/signup'

/** Abre a conversa com o suporte. Sem o número configurado, não aparece. */
export default function SupportWhatsApp({ label, message, className = 'btn-primary w-full' }: {
  label: string
  message: string
  className?: string
}) {
  const link = whatsappLink(SUPPORT_WHATSAPP, message)
  if (!link) return null
  return (
    <a href={link} target="_blank" rel="noopener noreferrer" className={className}>
      <MessageCircle size={20} /> {label}
    </a>
  )
}
