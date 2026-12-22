'use client'

import { useEffect } from 'react'
import BrandMark from '@/components/ui/BrandMark'
import { reportError } from '@/lib/errorReport'

/** Erro inesperado numa tela: mensagem com saída, no lugar da tela branca do Next. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
    reportError(error)
  }, [error])

  return (
    <main className="min-h-dvh flex items-center justify-center px-5">
      <div className="w-full max-w-sm text-center">
        <BrandMark withName={false} />
        <h1 className="font-display text-[28px] font-semibold mt-5">Algo deu errado nesta tela</h1>
        <p className="text-muted mt-1">O que já foi salvo continua salvo. Tente de novo; se continuar, feche e abra o app.</p>
        <div className="flex flex-col gap-2 mt-6">
          <button type="button" className="btn-primary" onClick={reset}>Tentar de novo</button>
          {/* Recarga inteira de propósito: limpa o estado que quebrou a tela */}
          {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
          <button type="button" className="btn-outline" onClick={() => window.location.assign('/dashboard')}>Ir para Hoje</button>
        </div>
      </div>
    </main>
  )
}
