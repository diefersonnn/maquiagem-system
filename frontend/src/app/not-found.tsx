'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import BrandMark from '@/components/ui/BrandMark'
import { Loading } from '@/components/ui/bits'

/**
 * Página não encontrada. Endereços antigos do perfil (/clients/<id>, de favoritos e links salvos)
 * são levados para o novo endereço (/cliente?id=<id>), exigido pelo site estático.
 */
export default function NotFound() {
  const router = useRouter()
  const [redirecting, setRedirecting] = useState(true)

  useEffect(() => {
    const match = /^\/clients\/([^/?#]+)\/?$/.exec(window.location.pathname)
    if (match) router.replace(`/cliente?id=${encodeURIComponent(decodeURIComponent(match[1]))}`)
    else setRedirecting(false)
  }, [router])

  if (redirecting) return <div className="min-h-dvh flex items-center justify-center"><Loading /></div>

  return (
    <main className="min-h-dvh flex items-center justify-center px-5">
      <div className="w-full max-w-sm text-center">
        <BrandMark withName={false} />
        <h1 className="font-display text-[28px] font-semibold mt-5">Página não encontrada</h1>
        <p className="text-muted mt-1">O endereço não existe ou mudou de lugar.</p>
        <Link href="/dashboard" className="btn-primary mt-6">Ir para Hoje</Link>
      </div>
    </main>
  )
}
