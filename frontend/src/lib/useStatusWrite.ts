'use client'

import { useCallback } from 'react'
import type { AppointmentStatus, AppointmentView } from '@/types'
import { STATUS_LABEL } from './domain/status'
import { setAppointmentStatus } from './firestore'
import { syncFromView } from './refdata'
import { useWrite } from './useWrite'

/**
 * Muda a situação de um atendimento. Feito e Faltou mexem no Caixa com um toque só, então o aviso
 * traz "Desfazer", que devolve a situação exata de antes (quem estava Confirmado volta Confirmado).
 */
export function useStatusWrite() {
  const { busy, run } = useWrite()

  const setStatus = useCallback((apt: AppointmentView, status: AppointmentStatus, done: string) => {
    const before = syncFromView(apt)
    const undoable = status === 'COMPLETED' || status === 'NO_SHOW'
    return run(status, () => setAppointmentStatus(before, status), done, undoable
      ? { action: () => setAppointmentStatus(before, before.status), done: `Desfeito: voltou para ${STATUS_LABEL[before.status]}` }
      : undefined)
  }, [run])

  return { busy, run, setStatus }
}
