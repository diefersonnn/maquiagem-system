'use client'

import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import BrandMark from '@/components/ui/BrandMark'
import { EmptyState } from '@/components/ui/bits'
import { logout } from '@/lib/auth'

/** Moldura das telas de quem entrou mas ainda não tem o que abrir: aviso, ações e Sair da conta. */
export default function AccountGate({
  icon, title, text, email, children,
}: {
  icon: LucideIcon
  title: string
  text: string
  email: string | null
  children?: React.ReactNode
}) {
  const [leaving, setLeaving] = useState(false)

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <BrandMark />
        <div className="card mt-8 pb-6">
          <div role="status"><EmptyState icon={icon} title={title} text={text} className="pb-5" /></div>
          <div className="px-6 space-y-2">
            {children}
            <button
              aria-busy={leaving}
              type="button"
              className="btn-ghost w-full"
              disabled={leaving}
              onClick={async () => { setLeaving(true); await logout() }}
            >
              {leaving ? 'Saindo…' : 'Sair da conta'}
            </button>
          </div>
        </div>
        {email && <p className="text-center text-[14px] text-muted mt-4 break-all">Conta: {email}</p>}
      </div>
    </main>
  )
}
