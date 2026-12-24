'use client'

import { useEffect, useState } from 'react'
import { CloudOff } from 'lucide-react'
import { onPendingWrites } from '@/lib/firestore'
import { offlineText } from '@/lib/domain/offline'

/**
 * Faixa fixa enquanto o aparelho está sem internet: dá para continuar usando, e o que for salvo
 * fica no aparelho até a conexão voltar. Mostra quantas alterações ainda esperam.
 */
export default function OfflineNotice() {
  const [online, setOnline] = useState(true)
  const [pending, setPending] = useState(0)

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine)
    sync()
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    const stop = onPendingWrites(setPending)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
      stop()
    }
  }, [])

  const text = offlineText(online, pending)
  return (
    <div role="status" className="empty:hidden">
      {text && (
        <p className="mt-3 rounded-2xl bg-ink text-bg px-4 py-2.5 flex items-center gap-3 text-[15px] leading-snug">
          <CloudOff size={20} className="shrink-0" aria-hidden />
          <span className="flex-1">{text}</span>
        </p>
      )}
    </div>
  )
}
