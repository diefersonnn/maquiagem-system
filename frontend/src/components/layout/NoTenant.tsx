'use client'

import { CloudOff, DoorClosed } from 'lucide-react'
import { errorMessage } from '@/lib/firestore'
import type { TenantState } from '@/lib/useTenantAccess'
import AccountGate from './AccountGate'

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
  return (
    <AccountGate {...content(access)} email={email}>
      <button type="button" className="btn-primary w-full" onClick={() => window.location.reload()}>Tentar de novo</button>
    </AccountGate>
  )
}
