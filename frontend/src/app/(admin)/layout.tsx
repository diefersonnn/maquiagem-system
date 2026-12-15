'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { RefDataProvider, useRefData } from '@/lib/refdata'
import { errorMessage } from '@/lib/firestore'
import { useTenantAccess } from '@/lib/useTenantAccess'
import { AgendaActionsProvider } from '@/components/appointments/AgendaActions'
import Sidebar from '@/components/layout/Sidebar'
import BottomNav from '@/components/layout/BottomNav'
import NoTenant from '@/components/layout/NoTenant'
import { Loading } from '@/components/ui/bits'

function RefDataError() {
  const { error } = useRefData()
  if (!error) return null
  return (
    <div role="alert" className="mt-3 rounded-2xl bg-goldbg text-goldink px-4 py-3 text-[15px]">
      Não foi possível carregar os cadastros. {errorMessage(error, 'Verifique a internet.')}
    </div>
  )
}

/** Área logada, só para conta com espaço: barra lateral no computador, barra inferior com "+" no celular. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [user, setUser] = useState<{ uid: string; email: string | null } | null>(null)
  const access = useTenantAccess(user?.uid ?? null)

  useEffect(() => onAuthStateChanged(auth, u => {
    setUser(u && { uid: u.uid, email: u.email })
    if (!u) router.replace('/login')
  }), [router])

  if (!user || access.status === 'loading') {
    return <div className="min-h-dvh flex items-center justify-center"><Loading label="Abrindo…" /></div>
  }

  if (access.status !== 'ready') return <NoTenant access={access} email={user.email} />

  return (
    <RefDataProvider>
      <AgendaActionsProvider>
        <Sidebar />
        <div className="lg:pl-64">
          <main className="max-w-3xl mx-auto px-4 sm:px-6 pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-12">
            <RefDataError />
            {children}
          </main>
        </div>
        <BottomNav />
      </AgendaActionsProvider>
    </RefDataProvider>
  )
}
