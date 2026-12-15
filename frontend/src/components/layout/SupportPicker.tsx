'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, DoorClosed, Search } from 'lucide-react'
import SignupQueue from '@/components/signup/SignupQueue'
import BrandMark from '@/components/ui/BrandMark'
import { Avatar, EmptyState, ErrorState, Loading } from '@/components/ui/bits'
import { logout } from '@/lib/auth'
import { errorMessage } from '@/lib/firestore'
import { enterTenant, loadSupportSpaces } from '@/lib/support'
import { addSpace, filterSpaces, SUPPORT_HOURS, type SupportSpace } from '@/lib/domain/support'
import { TENANT_TEXTS } from '@/lib/domain/tenantType'

/** Primeira tela da conta de suporte: analisar cadastros e escolher qual espaço abrir. */
export default function SupportPicker({ uid, name, email }: { uid: string; name: string; email: string | null }) {
  const [spaces, setSpaces] = useState<SupportSpace[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [entering, setEntering] = useState<string | null>(null)
  const [enterError, setEnterError] = useState('')
  const [leaving, setLeaving] = useState(false)

  const load = useCallback(() => {
    setLoadError('')
    loadSupportSpaces().then(setSpaces, err => setLoadError(errorMessage(err, 'Verifique a internet e tente de novo.')))
  }, [])
  useEffect(load, [load])

  const enter = async (id: string) => {
    setEnterError('')
    setEntering(id)
    try {
      await enterTenant(uid, name, id)
    } catch (err) {
      setEnterError(errorMessage(err, 'Não foi possível entrar. Tente de novo.'))
      setEntering(null)
    }
  }

  const found = spaces && filterSpaces(spaces, search)

  return (
    <main className="max-w-md mx-auto min-h-dvh px-5 py-10">
      <BrandMark />
      <div className="mt-8">
        <SignupQueue
          reviewerUid={uid}
          onApproved={r => setSpaces(list => list && addSpace(list, { id: r.id, name: r.negocio, type: r.type, ownerName: r.nome, ownerEmail: r.email }))}
        />
      </div>
      <h1 className="font-display font-semibold text-[26px] leading-tight mt-8">Escolher espaço</h1>
      <p className="text-[15px] text-muted mt-1 mb-4">
        Cada entrada fica registrada, e a profissional vê em Ajustes. O acesso vale por {SUPPORT_HOURS} horas.
      </p>

      {loadError ? <ErrorState message={loadError} onRetry={load} /> : !found ? <Loading label="Buscando os espaços…" /> : (
        <>
          <div className="relative">
            <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
            <input
              type="text"
              enterKeyHint="search"
              className="input pl-12"
              placeholder="Nome ou e-mail"
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Buscar espaço"
              autoComplete="off"
            />
          </div>

          {enterError && <p role="alert" className="mt-3 rounded-2xl bg-goldbg text-goldink px-4 py-3 text-[15px]">{enterError}</p>}

          <div className="card overflow-hidden divide-y divide-line mt-4">
            {found.length === 0 ? (
              <EmptyState icon={DoorClosed} title="Nenhum espaço encontrado" text={search ? 'Confira o nome ou o e-mail.' : undefined} />
            ) : found.map(s => (
              <button
                key={s.id}
                type="button"
                disabled={entering !== null}
                onClick={() => enter(s.id)}
                className="flex items-center gap-3 w-full min-h-[72px] px-4 py-2.5 text-left hover:bg-ink/[.03] active:bg-ink/[.06] disabled:opacity-60"
              >
                <Avatar name={s.name} />
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold truncate">{s.name || 'Espaço sem nome'}</span>
                  <span className="block text-[14px] text-muted truncate">
                    {entering === s.id ? 'Registrando a entrada…' : [TENANT_TEXTS[s.type].label, s.ownerName].filter(Boolean).join(' · ')}
                  </span>
                  <span className="block text-[14px] text-muted truncate">{s.ownerEmail}</span>
                </span>
                <ChevronRight size={18} className="text-muted shrink-0" aria-hidden />
              </button>
            ))}
          </div>
        </>
      )}

      <button
        type="button"
        className="btn-ghost w-full mt-6"
        disabled={leaving}
        onClick={async () => { setLeaving(true); await logout() }}
      >
        {leaving ? 'Saindo…' : 'Sair da conta'}
      </button>
      {email && <p className="text-center text-[14px] text-muted mt-2 break-all">Conta: {email}</p>}
    </main>
  )
}
