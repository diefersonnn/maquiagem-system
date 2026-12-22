'use client'

import Link from 'next/link'
import { ChevronRight, Sparkles } from 'lucide-react'
import { useRefData } from '@/lib/refdata'

/** Tela Hoje: enquanto não houver serviço ativo, mostra por onde começar. */
export default function StarterNotice() {
  const ref = useRefData()
  if (!ref.ready || ref.activeServices.length > 0) return null
  return (
    <Link href="/settings?tab=servicos" className="card mt-4 p-4 flex items-center gap-3 bg-soft text-brand shadow-none">
      <Sparkles size={22} className="shrink-0" aria-hidden />
      <span className="flex-1 min-w-0">
        <span className="block font-semibold">Comece pelos seus serviços</span>
        <span className="block text-[15px] text-ink/80">Cadastre o que você faz, com preço e duração, para poder agendar.</span>
      </span>
      <ChevronRight size={18} className="shrink-0" aria-hidden />
    </Link>
  )
}
