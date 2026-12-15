'use client'

import { useEffect, useState } from 'react'
import { doc, onSnapshot, type FirestoreError } from 'firebase/firestore'
import { db } from './firebase'
import { openTenant } from './paths'
import { resolveTenantAccess } from './domain/tenant'

export type TenantState =
  | { status: 'loading' | 'ready' | 'none' | 'offline' }
  | { status: 'error'; error: FirestoreError }

const LOADING: TenantState = { status: 'loading' }

/** Depois disso sem resposta do servidor, a tela avisa que falta internet (e continua tentando). */
const SERVER_TIMEOUT_MS = 10_000

/**
 * Descobre o espaço da conta em users/{uid}. Com a cópia do aparelho, abre na hora e sem
 * internet; o servidor confirma em seguida, ao vivo.
 */
export function useTenantAccess(uid: string | null): TenantState {
  const [state, setState] = useState<{ uid: string | null; access: TenantState }>({ uid: null, access: LOADING })

  useEffect(() => {
    if (!uid) return
    const update = (access: TenantState) => setState({ uid, access })
    const timer = setTimeout(() => update({ status: 'offline' }), SERVER_TIMEOUT_MS)

    const unsub = onSnapshot(
      doc(db, 'users', uid),
      // Sem isto, um "não existe" do aparelho, depois confirmado pelo servidor, não avisaria de novo
      { includeMetadataChanges: true },
      snap => {
        const access = resolveTenantAccess(snap.data() ?? null, snap.metadata.fromCache)
        if (access.kind === 'unknown') return
        clearTimeout(timer)
        if (access.kind === 'none') update({ status: 'none' })
        else if (openTenant(access.tenantId)) setState(s => (s.uid === uid && s.access.status === 'ready' ? s : { uid, access: { status: 'ready' } }))
        else window.location.reload()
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
