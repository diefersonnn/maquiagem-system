'use client'

/**
 * Agenda única: um só conjunto de atendimentos para o app inteiro, lido "só o que mudou"
 * (ver syncedCollection.ts). Traz os agendados e confirmados de qualquer data e todos os da janela
 * de uma semana atrás até 60 dias à frente.
 *
 * Antes, Hoje, Fechar o dia, Agenda, Novo agendamento, Google Agenda e horários livres pediam ao banco
 * os mesmos dias, cada um por conta própria, e tudo de novo a cada abertura depois de uma pausa.
 * Agora as telas filtram daqui (lib/live.ts); só o que fica fora da janela é pedido à parte.
 */
import { createContext, useContext, useMemo, useState } from 'react'
import { addDays, endOfDay, startOfDay } from 'date-fns'
import type { FirestoreError } from 'firebase/firestore'
import type { Appointment } from '@/types'
import { queries, toAppointment } from './firestore'
import { useSyncedCollection } from './syncedCollection'
import { useRefData } from './refdata'
import { isOpen } from './domain/status'
import { SYNC_FUTURE_DAYS } from './domain/googleSync'

/** Para trás: cobre a semana da Agenda aberta hoje e o "ontem" do Google Agenda */
export const AGENDA_PAST_DAYS = 7
/** Para frente: o mesmo alcance do Google Agenda */
export const AGENDA_FUTURE_DAYS = SYNC_FUTURE_DAYS

export interface Agenda {
  start: Date
  end: Date
  /** Em ordem de data; undefined enquanto carrega */
  apts: Appointment[] | undefined
  error: FirestoreError | null
}

const AgendaContext = createContext<Agenda | null>(null)

export function AgendaProvider({ children }: { children: React.ReactNode }) {
  const ref = useRefData()
  const [win] = useState(() => {
    const today = startOfDay(new Date())
    return { start: addDays(today, -AGENDA_PAST_DAYS), end: endOfDay(addDays(today, AGENDA_FUTURE_DAYS)) }
  })
  const { docs, error } = useSyncedCollection(true, {
    name: 'agenda',
    collection: 'appointments',
    full: () => [queries.openAppointments(), queries.appointmentsBetween(win.start, win.end)],
    keep: d => {
      const a = toAppointment(d)
      return !!a && (isOpen(a.status) || (a.date >= win.start && a.date <= win.end))
    },
  })
  const deleted = ref.deleted
  const apts = useMemo(() => docs
    ?.map(toAppointment)
    .filter((a): a is Appointment => !!a && !deleted.has(a.id))
    .sort((a, b) => a.date.getTime() - b.date.getTime()), [docs, deleted])

  const value = useMemo<Agenda>(() => ({ start: win.start, end: win.end, apts, error }), [win, apts, error])
  return <AgendaContext.Provider value={value}>{children}</AgendaContext.Provider>
}

/** A agenda única, ou null fora da área logada. */
export function useAgenda(): Agenda | null {
  return useContext(AgendaContext)
}
