'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { CalendarClock, Lock } from 'lucide-react'
import { hasBilling } from '@/lib/billing'
import { PLATFORM_NAME } from '@/lib/brand'
import { useNow } from '@/lib/hooks'
import { useTrial } from '@/lib/trial'
import { accessNotice, type Subscription } from '@/lib/domain/subscription'
import SupportWhatsApp from './SupportWhatsApp'

/** Aviso no alto de todas as telas quando o acesso está perto de vencer ou venceu, ou quando o teste grátis está acabando. */
export default function AccessNotice({ subscription, email }: { subscription: Subscription; email: string | null }) {
  const paying = useSearchParams().get('tab') === 'assinatura'
  const trial = useTrial(subscription.paidUntil)
  const notice = accessNotice({ ...subscription, trial }, useNow())
  if (!notice) return null
  const Icon = notice.state === 'readOnly' ? Lock : CalendarClock

  return (
    <div role="status" className="mt-3 rounded-2xl bg-goldbg text-goldink px-4 py-3 flex items-start gap-3">
      <Icon size={20} className="shrink-0 mt-0.5" aria-hidden />
      <div className="flex-1 min-w-0">
        <p className="font-semibold">{notice.title}</p>
        <p className="text-[15px]">{notice.text}</p>
        <div className="flex flex-wrap gap-2 mt-2 empty:hidden">
          {hasBilling ? !paying && <Link href="/settings?tab=assinatura" className="btn-soft">{trial ? 'Assinar' : 'Pagar assinatura'}</Link> : (
            <SupportWhatsApp
              className="btn-soft"
              label="Falar com o suporte"
              message={`Oi! Quero renovar a minha assinatura do ${PLATFORM_NAME}.${email ? ` Minha conta: ${email}` : ''}`}
            />
          )}
          {notice.state === 'readOnly' && <Link href="/settings?tab=backup" className="btn-soft">Baixar backup</Link>}
        </div>
      </div>
    </div>
  )
}
