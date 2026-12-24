'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { RefDataProvider, useRefData } from '@/lib/refdata'
import { AgendaProvider } from '@/lib/agenda'
import { errorMessage } from '@/lib/firestore'
import { forgetSupportChoice } from '@/lib/support'
import { clearClientSearch } from '@/lib/clientSearch'
import { useTenantAccess } from '@/lib/useTenantAccess'
import { AgendaActionsProvider } from '@/components/appointments/AgendaActions'
import SignupStatus from '@/components/signup/SignupStatus'
import AccessNotice from '@/components/layout/AccessNotice'
import TermsNotice from '@/components/layout/TermsNotice'
import OfflineNotice from '@/components/layout/OfflineNotice'
import Sidebar from '@/components/layout/Sidebar'
import BottomNav from '@/components/layout/BottomNav'
import NoTenant from '@/components/layout/NoTenant'
import SupportBanner from '@/components/layout/SupportBanner'
import SupportPicker from '@/components/layout/SupportPicker'
import UpdateNotice from '@/components/layout/UpdateNotice'
import FreeTimesSync from '@/components/layout/FreeTimesSync'
import GoogleSync from '@/components/layout/GoogleSync'
import NoticeCounts from '@/components/layout/NoticeCounts'
import StarterSetup from '@/components/layout/StarterSetup'
import { Loading } from '@/components/ui/bits'
// Guarda a oferta de instalação do Chrome, que chega logo ao abrir
import '@/lib/install'

function RefDataError() {
  const { error } = useRefData()
  if (!error) return null
  return (
    <div role="alert" className="mt-3 rounded-2xl bg-goldbg text-goldink px-4 py-3 text-[15px]">
      Não foi possível carregar os cadastros. {errorMessage(error, 'Verifique a internet.')}
    </div>
  )
}

/**
 * Área logada: barra lateral no computador, barra inferior com "+" no celular. Só abre para conta
 * com espaço, ou para o suporte depois de escolher um. Quem ainda não tem espaço vê o próprio cadastro.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [user, setUser] = useState<{ uid: string; email: string | null } | null>(null)
  const access = useTenantAccess(user?.uid ?? null)

  useEffect(() => onAuthStateChanged(auth, u => {
    setUser(u && { uid: u.uid, email: u.email })
    if (u) return
    clearClientSearch()
    forgetSupportChoice() // entrar de novo pede outra escolha, e outro registro
    router.replace('/login')
  }), [router])

  if (!user || access.status === 'loading') {
    return <div className="min-h-dvh flex items-center justify-center"><Loading label="Abrindo…" /></div>
  }

  if (access.status === 'choose') return <SupportPicker uid={user.uid} name={access.name} email={user.email} />

  if (access.status === 'none') return <SignupStatus key={user.uid} uid={user.uid} email={user.email} />

  if (access.status !== 'ready') return <NoTenant access={access} email={user.email} />

  return (
    <RefDataProvider support={access.support} subscription={access.subscription}>
      <AgendaProvider>
        <AgendaActionsProvider>
          {/* Teclado no computador: o primeiro Tab pula o menu. Escondido até receber o foco */}
          <a href="#conteudo" className="btn-primary fixed left-4 top-4 z-[80] max-w-[calc(100vw-2rem)] -translate-y-24 focus:translate-y-0">Pular para o conteúdo</a>
          <Sidebar />
          <div className="lg:pl-64">
            {access.support && <SupportBanner uid={user.uid} />}
            <main id="conteudo" tabIndex={-1} className="outline-none max-w-3xl mx-auto px-4 sm:px-6 pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-12">
              <OfflineNotice />
              <Suspense fallback={null}><AccessNotice subscription={access.subscription} email={user.email} /></Suspense>
              {!access.support && <TermsNotice uid={user.uid} accepted={access.terms} />}
              <RefDataError />
              {children}
            </main>
          </div>
          <BottomNav />
          <UpdateNotice />
          <FreeTimesSync />
          <GoogleSync />
          <NoticeCounts />
          <StarterSetup />
        </AgendaActionsProvider>
      </AgendaProvider>
    </RefDataProvider>
  )
}
