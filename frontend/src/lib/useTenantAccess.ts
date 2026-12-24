'use client'

import { useEffect, useState } from 'react'
import { setProfileName } from '@/hooks/useAuth'
import { onSnapshot, serverTimestamp, updateDoc, type FirestoreError } from 'firebase/firestore'
import { setPaidUntil, toDate, toSubscription } from './firestore'
import { openTenant, userDoc } from './paths'
import { shouldRecordAccess } from './domain/lastAccess'
import type { Subscription } from './domain/subscription'
import { resolveTenantAccess } from './domain/tenant'
import { savedSupportChoice } from './support'

export type TenantState =
  | { status: 'loading' | 'none' | 'offline' }
  /** Para o suporte, a assinatura vem vazia: ele não tem vencimento */
  /** terms: versão dos termos que a dona confirmou ter lido no app (users.termos), se confirmou */
  | { status: 'ready'; support: boolean; subscription: Subscription; terms: string | null }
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
    const open = (tenantId: string, support: boolean, subscription: Subscription, terms: string | null = null) => {
      if (!openTenant(tenantId)) return window.location.reload()
      setPaidUntil(subscription.paidUntil)
      setState(s => {
        const same = s.uid === uid && s.access.status === 'ready' && s.access.terms === terms
          && JSON.stringify(s.access.subscription) === JSON.stringify(subscription)
        return same ? s : { uid, access: { status: 'ready', support, subscription, terms } }
      })
    }
    const timer = setTimeout(() => update({ status: 'offline' }), SERVER_TIMEOUT_MS)
    // Último acesso, que o suporte vê: uma vez por carregamento, conferido no servidor.
    // Falhou (sem internet, regras antigas)? Fica para a próxima vez, sem aviso.
    let recorded = false
    const recordAccess = (last: Date | null) => {
      if (recorded || !shouldRecordAccess(last, new Date())) return
      recorded = true
      updateDoc(userDoc(uid), { ultimoAcesso: serverTimestamp() }).catch(() => { /* fica para a próxima vez */ })
    }

    const unsub = onSnapshot(
      userDoc(uid),
      // Sem isto, um "não existe" do aparelho, depois confirmado pelo servidor, não avisaria de novo
      { includeMetadataChanges: true },
      snap => {
        const access = resolveTenantAccess(snap.data() ?? null, snap.metadata.fromCache)
        if (access.kind === 'unknown') return
        clearTimeout(timer)
        setProfileName(snap.data()?.nome)
        if (access.kind === 'none') return update({ status: 'none' })
        if (access.kind === 'tenant') {
          if (!snap.metadata.fromCache) recordAccess(toDate(snap.data()?.ultimoAcesso))
          const terms = snap.data()?.termos
          return open(access.tenantId, false, toSubscription(snap.data() ?? {}), typeof terms === 'string' ? terms : null)
        }
        const choice = savedSupportChoice(uid)
        if (choice) open(choice.tenantId, true, toSubscription({}))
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
