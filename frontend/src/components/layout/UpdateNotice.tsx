'use client'

import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { hasNewVersion, readPublished, VERSION_CHECK_MS } from '@/lib/domain/version'

const CURRENT = process.env.NEXT_PUBLIC_APP_VERSION ?? ''

/**
 * Quem deixa o app aberto por dias fica na versão antiga. Ao voltar para o app e a cada 30 min,
 * confere /versao.json; se saiu versão nova, oferece atualizar (nunca recarrega sozinho, para não perder o que está sendo digitado).
 */
export default function UpdateNotice() {
  const [available, setAvailable] = useState(false)

  useEffect(() => {
    if (!CURRENT) return
    const check = async () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return
      try {
        const response = await fetch('/versao.json', { cache: 'no-store' })
        if (response.ok && hasNewVersion(CURRENT, readPublished(await response.json()))) setAvailable(true)
      } catch { /* sem internet: confere na próxima */ }
    }
    const timer = setInterval(check, VERSION_CHECK_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  if (!available) return null
  return (
    <div role="status" className="fixed inset-x-0 bottom-[calc(88px+env(safe-area-inset-bottom))] lg:bottom-6 z-40 px-4 pointer-events-none">
      <button
        type="button"
        className="pointer-events-auto mx-auto flex w-full max-w-sm items-center gap-3 rounded-2xl bg-ink text-bg px-4 py-3 shadow-lg text-left"
        onClick={() => window.location.reload()}
      >
        <RefreshCw size={20} className="shrink-0" aria-hidden />
        <span className="flex-1 text-[15px] leading-snug">Tem versão nova do app. <span className="font-semibold underline">Tocar para atualizar</span></span>
      </button>
    </div>
  )
}
