'use client'

import { useCallback, useEffect, useState } from 'react'
import { CalendarClock, ChevronRight, DoorClosed, Search } from 'lucide-react'
import SignupQueue from '@/components/signup/SignupQueue'
import BrandMark from '@/components/ui/BrandMark'
import { Avatar, EmptyState, ErrorState, Loading } from '@/components/ui/bits'
import { logout } from '@/lib/auth'
import { errorMessage } from '@/lib/firestore'
import { enterTenant, loadSupportSpaces } from '@/lib/support'
import { addSpace, filterSpaces, inSituation, SITUATION_FILTERS, SUPPORT_HOURS, type SituationFilter, type SupportSpace } from '@/lib/domain/support'
import { lastAccessLabel } from '@/lib/domain/lastAccess'
import { accessLabel } from '@/lib/domain/subscription'
import { TENANT_TEXTS } from '@/lib/domain/tenantType'
import { formatCurrency } from '@/lib/utils'
import SecondFactorPanel from './SecondFactorPanel'
import SubscriptionSheet from './SubscriptionSheet'

const FILTER_IDS = Object.keys(SITUATION_FILTERS) as SituationFilter[]

const situation = (s: SupportSpace) =>
  `${accessLabel(s.paidUntil, new Date())}${s.monthlyPrice ? ` · ${formatCurrency(s.monthlyPrice)} por mês` : ''}`

/** Primeira tela da conta de suporte: analisar cadastros, cuidar das assinaturas e escolher qual espaço abrir. */
export default function SupportPicker({ uid, name, email }: { uid: string; name: string; email: string | null }) {
  const [spaces, setSpaces] = useState<SupportSpace[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<SituationFilter>('todos')
  const [entering, setEntering] = useState<string | null>(null)
  const [enterError, setEnterError] = useState('')
  const [paying, setPaying] = useState<SupportSpace | null>(null)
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

  const now = new Date()
  const count = (f: SituationFilter) => spaces?.filter(s => inSituation(s, f, now)).length ?? 0
  const found = spaces && filterSpaces(spaces, search).filter(s => inSituation(s, filter, now))

  return (
    <main className="max-w-md mx-auto min-h-dvh px-5 py-10">
      <BrandMark />
      <div className="mt-8">
        <SignupQueue
          reviewerUid={uid}
          onApproved={(r, paidUntil) => setSpaces(list => list && addSpace(list, { id: r.id, name: r.negocio, type: r.type, ownerUid: r.id, ownerName: r.nome, ownerEmail: r.email, paidUntil, monthlyPrice: null, lastAccess: null }))}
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

          <div role="group" aria-label="Filtrar pela situação da assinatura" className="flex flex-wrap gap-2 mt-3">
            {FILTER_IDS.map(f => (
              <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {SITUATION_FILTERS[f]}{f !== 'todos' && <span className="num"> ({count(f)})</span>}
              </button>
            ))}
          </div>

          {enterError && <p role="alert" className="mt-3 rounded-2xl bg-goldbg text-goldink px-4 py-3 text-[15px]">{enterError}</p>}

          <div className="card overflow-hidden divide-y divide-line mt-4">
            {found.length === 0 ? (
              <EmptyState icon={DoorClosed} title="Nenhum espaço encontrado" text={search ? 'Confira o nome ou o e-mail.' : filter !== 'todos' ? 'Nenhuma conta nesta situação agora.' : undefined} />
            ) : found.map(s => (
              <div key={s.id}>
                <button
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
                    {s.ownerUid && <span className="block text-[14px] text-muted truncate">{lastAccessLabel(s.lastAccess, new Date())}</span>}
                  </span>
                  <ChevronRight size={18} className="text-muted shrink-0" aria-hidden />
                </button>
                {s.ownerUid && (
                  <button
                    type="button"
                    disabled={entering !== null}
                    onClick={() => setPaying(s)}
                    aria-label={`Mudar a assinatura de ${s.name || 'espaço sem nome'}. ${situation(s)}`}
                    className="flex items-center gap-2 w-full min-h-12 pl-[72px] pr-4 pb-1 text-left text-[14px] font-semibold text-brand hover:bg-ink/[.03] active:bg-ink/[.06] disabled:opacity-60"
                  >
                    <CalendarClock size={16} className="shrink-0" aria-hidden /> {situation(s)}
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {paying && (
        <SubscriptionSheet
          space={paying}
          onClose={() => setPaying(null)}
          onSaved={change => setSpaces(list => list && list.map(s => (s.id === paying.id ? { ...s, ...change } : s)))}
        />
      )}

      <SecondFactorPanel />

      <button
        aria-busy={leaving}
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
