'use client'

import { useEffect, useState } from 'react'
import { setProfileName } from '@/hooks/useAuth'
import { doc, onSnapshot, type FirestoreError } from 'firebase/firestore'
import { db } from './firebase'
import { setPaidUntil, toDate } from './firestore'
import { openTenant } from './paths'
import { resolveTenantAccess } from './domain/tenant'
import { savedSupportChoice } from './support'

export type TenantState =
  | { status: 'loading' | 'none' | 'offline' }
  /** paidUntil: vencimento da assinatura (null = não vence, ou quem abriu foi o suporte) */
  | { status: 'ready'; support: boolean; paidUntil: Date | null }
  /** Conta de suporte que ainda não escolheu o espaço */
  | { status: 'choose'; name: string }
  | { status: 'error'; error: FirestoreError }

const LOADING: TenantState = { status: 'loading' }

/** Depois disso sem resposta do servidor, a tela avisa que falta internet (e continua tentando). */
const SERVER_TIMEOUT_MS = 10_000

/**
 * Descobre o espaço da conta em users/{uid}. Com a cópia do aparelho, abre na hora e sem
 * internet; o servidor confirma em seguida, ao vivo. Na conta de suporte, o espaço é o escolhido
 * nesta aba.
 */
export function useTenantAccess(uid: string | null): TenantState {
  const [state, setState] = useState<{ uid: string | null; access: TenantState }>({ uid: null, access: LOADING })

  useEffect(() => {
    if (!uid) return
    const update = (access: TenantState) => setState({ uid, access })
    const open = (tenantId: string, support: boolean, paidUntil: Date | null) => {
      if (!openTenant(tenantId)) return window.location.reload()
      setPaidUntil(paidUntil)
      setState(s => {
        const same = s.uid === uid && s.access.status === 'ready' && s.access.paidUntil?.getTime() === paidUntil?.getTime()
        return same ? s : { uid, access: { status: 'ready', support, paidUntil } }
      })
    }
    const timer = setTimeout(() => update({ status: 'offline' }), SERVER_TIMEOUT_MS)

    const unsub = onSnapshot(
      doc(db, 'users', uid),
      // Sem isto, um "não existe" do aparelho, depois confirmado pelo servidor, não avisaria de novo
      { includeMetadataChanges: true },
      snap => {
        const access = resolveTenantAccess(snap.data() ?? null, snap.metadata.fromCache)
        if (access.kind === 'unknown') return
        clearTimeout(timer)
        setProfileName(snap.data()?.nome)
        if (access.kind === 'none') return update({ status: 'none' })
        if (access.kind === 'tenant') return open(access.tenantId, false, toDate(snap.data()?.pagoAte))
        const choice = savedSupportChoice(uid)
        if (choice) open(choice.tenantId, true, null)
        else update({ status: 'choose', name: access.name })
      },
      error => {
        clearTimeout(timer)
        update({ status: 'error', error })
      },
    )
    return () => { clearTimeout(timer); unsub() }
  }, [uid])

  // Resposta de outra conta não vale para esta
  return state.uid === uid ? state.access : LOADING
}
