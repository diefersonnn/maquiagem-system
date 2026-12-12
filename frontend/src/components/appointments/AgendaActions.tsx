'use client'

import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import type { AppointmentView } from '@/types'
import BookingSheet, { type BookingPrefill } from './BookingSheet'
import AppointmentSheet from './AppointmentSheet'

interface AgendaActions {
  /** Abre o novo agendamento (pelo "+", por "Agendar" na ficha ou por "Encaixar") */
  newAppointment: (prefill?: BookingPrefill) => void
  editAppointment: (apt: AppointmentView, focus?: 'date') => void
  showAppointment: (id: string) => void
}

const AgendaActionsContext = createContext<AgendaActions | null>(null)

export function AgendaActionsProvider({ children }: { children: React.ReactNode }) {
  const [booking, setBooking] = useState<{ n: number; prefill?: BookingPrefill; appointment?: AppointmentView; focus?: 'date' } | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const counter = useRef(0)

  const closeDetail = useCallback(() => setDetailId(null), [])
  const closeBooking = useCallback(() => setBooking(null), [])

  const api = useMemo<AgendaActions>(() => ({
    newAppointment: prefill => setBooking({ n: ++counter.current, prefill }),
    editAppointment: (appointment, focus) => {
      setDetailId(null)
      setBooking({ n: ++counter.current, appointment, focus })
    },
    showAppointment: id => setDetailId(id),
  }), [])

  return (
    <AgendaActionsContext.Provider value={api}>
      {children}
      {detailId && <AppointmentSheet id={detailId} onClose={closeDetail} onEdit={api.editAppointment} />}
      {booking && (
        <BookingSheet
          key={booking.n}
          appointment={booking.appointment}
          prefill={booking.prefill}
          focus={booking.focus}
          onClose={closeBooking}
        />
      )}
    </AgendaActionsContext.Provider>
  )
}

export function useAgendaActions(): AgendaActions {
  const ctx = useContext(AgendaActionsContext)
  if (!ctx) throw new Error('useAgendaActions fora do AgendaActionsProvider')
  return ctx
}
