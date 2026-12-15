'use client'

import { useState } from 'react'
import { LifeBuoy } from 'lucide-react'
import { useToast } from '@/app/providers'
import { Loading } from '@/components/ui/bits'
import { errorMessage } from '@/lib/firestore'
import { useNow } from '@/lib/hooks'
import { useRefData } from '@/lib/refdata'
import { leaveTenant, savedSupportChoice } from '@/lib/support'
import { SUPPORT_HOURS } from '@/lib/domain/support'

/** Faixa fixa no topo enquanto o suporte está dentro de um espaço. */
export default function SupportBanner({ uid }: { uid: string }) {
  const { tenant } = useRefData()
  const { addToast } = useToast()
  const [leaving, setLeaving] = useState(false)
  useNow() // confere a cada minuto se o acesso venceu
  const expired = !savedSupportChoice(uid)

  const leave = async () => {
    setLeaving(true)
    try {
      await leaveTenant()
    } catch (err) {
      addToast('error', errorMessage(err))
      setLeaving(false)
    }
  }

  // Cobre a tela: ao apagar a cópia do aparelho, as leituras abertas terminam com erro
  if (leaving) return <div className="fixed inset-0 z-[60] bg-bg flex items-center justify-center"><Loading label="Saindo do espaço…" /></div>

  return (
    <div role="status" className="sticky top-0 z-30 bg-goldbg text-goldink border-b border-goldink/25 pt-[env(safe-area-inset-top)]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-1 flex items-center gap-2.5">
        <LifeBuoy size={20} className="shrink-0" aria-hidden />
        <p className="flex-1 min-w-0 text-[15px] leading-snug">
          <span className="font-semibold line-clamp-2 break-words">Modo suporte: {tenant.name || '…'}</span>
          {expired && <span className="block">O acesso de {SUPPORT_HOURS} horas venceu.</span>}
        </p>
        <button type="button" onClick={leave} className="btn shrink-0 px-3 -mr-3 underline underline-offset-4">
          {expired ? 'Entrar de novo' : 'Trocar de espaço'}
        </button>
      </div>
    </div>
  )
}
