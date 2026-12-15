'use client'

import { useState } from 'react'
import { CloudOff, DoorClosed } from 'lucide-react'
import BrandMark from '@/components/ui/BrandMark'
import { EmptyState } from '@/components/ui/bits'
import { logout } from '@/lib/auth'
import { errorMessage } from '@/lib/firestore'
import type { TenantState } from '@/lib/useTenantAccess'

function content(access: TenantState) {
  if (access.status === 'none') {
    return {
      icon: DoorClosed,
      title: 'Sua conta ainda não tem um espaço',
      text: 'O espaço é onde ficam a agenda, o cadastro de clientes e o caixa. Fale com o suporte para liberar o seu.',
    }
  }
  return {
    icon: CloudOff,
    title: 'Não foi possível abrir sua conta',
    text: access.status === 'error'
      ? errorMessage(access.error, 'Verifique a internet e tente de novo.')
      : 'Sem resposta do servidor. Verifique a internet: a tela abre sozinha quando a conexão voltar.',
  }
}

/** Conta sem espaço, ou que não conseguiu confirmar qual é o seu. */
export default function NoTenant({ access, email }: { access: TenantState; email: string | null }) {
  const [leaving, setLeaving] = useState(false)
  const { icon, title, text } = content(access)

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <BrandMark />
        <div className="card mt-8 pb-6" role="alert">
          <EmptyState icon={icon} title={title} text={text} className="pb-5" />
          <div className="px-6 space-y-2">
            <button type="button" className="btn-primary w-full" onClick={() => window.location.reload()}>Tentar de novo</button>
            <button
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
