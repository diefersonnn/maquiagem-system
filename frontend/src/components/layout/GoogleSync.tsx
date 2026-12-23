'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { addDays, endOfDay, startOfDay } from 'date-fns'
import { useAppointmentsBetween } from '@/lib/live'
import { useAppointmentViews, useRefData } from '@/lib/refdata'
import { hasGoogleServer, loadGoogle, pushToGoogle } from '@/lib/googleCalendar'
import { SYNC_FUTURE_DAYS, SYNC_PAST_DAYS } from '@/lib/domain/googleSync'

/** Ajustes › Google Agenda avisa por este evento quando conecta, troca a agenda ou desconecta. */
export const GOOGLE_CHANGED = 'blush-google-mudou'

// Conectado ou não, para outras telas (a Agenda mostra "Enviar ao Google Agenda" só para quem conectou)
let connectedNow = false
const listeners = new Set<() => void>()
function setConnectedNow(value: boolean) {
  if (connectedNow === value) return
  connectedNow = value
  listeners.forEach(listener => listener())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** O Google Agenda está conectado neste espaço. */
export function useGoogleConnected(): boolean {
  return useSyncExternalStore(subscribe, () => connectedNow, () => false)
}

/**
 * Com o Google Agenda conectado, leva cada mudança da agenda para lá: ao abrir o app e a cada
 * agendamento, remarcação ou cancelamento. Vale também para o que foi feito em outro aparelho.
 */
function Sync() {
  const ref = useRefData()
  const [today] = useState(() => startOfDay(new Date()))
  const query = useAppointmentsBetween(addDays(today, -SYNC_PAST_DAYS), endOfDay(addDays(today, SYNC_FUTURE_DAYS)))
  const views = useAppointmentViews(query.data)
  const [round, setRound] = useState(0)
  const key = useMemo(() => (views ? JSON.stringify(views.map(v => [v.id, v.date.getTime(), v.duration, v.status, v.clientLabel, v.serviceLabel])) : null), [views])

  useEffect(() => {
    const again = () => setRound(r => r + 1)
    window.addEventListener(GOOGLE_CHANGED, again)
    window.addEventListener('online', again)
    return () => { window.removeEventListener(GOOGLE_CHANGED, again); window.removeEventListener('online', again) }
  }, [])

  useEffect(() => {
    if (!views || key === null) return
    // Espera a agenda parar de mudar (vários toques seguidos viram um envio só)
    const timer = setTimeout(() => {
      pushToGoogle(views, ref.settings.intervalMinutes).catch(() => { /* sem internet ou desconectado: tenta na próxima mudança */ })
    }, 3000)
    return () => clearTimeout(timer)
    // key resume a agenda: os objetos mudam a cada leitura, o conteúdo não
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, round, ref.settings.intervalMinutes])
  return null
}

export default function GoogleSync() {
  const ref = useRefData()
  const [connected, setConnected] = useState(false)
  const enabled = hasGoogleServer && !ref.support && ref.ready

  useEffect(() => {
    if (!enabled) return
    let alive = true
    const check = () => loadGoogle().then(s => alive && setConnected(s.disponivel && s.conectado), () => { /* tenta ao abrir de novo */ })
    check()
    window.addEventListener(GOOGLE_CHANGED, check)
    return () => { alive = false; window.removeEventListener(GOOGLE_CHANGED, check) }
  }, [enabled])

  const on = enabled && connected
  useEffect(() => { setConnectedNow(on) }, [on])
  return on ? <Sync /> : null
}
