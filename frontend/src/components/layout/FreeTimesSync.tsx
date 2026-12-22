'use client'

import { useEffect, useMemo, useState } from 'react'
import { addDays, endOfDay, startOfDay } from 'date-fns'
import { useAppointmentsBetween, useBlocksFrom } from '@/lib/live'
import { hasPages, sendFreeTimes } from '@/lib/pages'
import { currentTenant } from '@/lib/paths'
import { useRefData } from '@/lib/refdata'
import { pageFreeTimes } from '@/lib/domain/workingHours'
import { TIMES_DAYS } from '@/lib/domain/publicTimes'

/** O que já foi mandado nesta aba, por espaço: só manda de novo quando muda. */
const sent = new Map<string, string>()

/**
 * Com "Mostrar horários livres" ligado em Minha página, mantém a lista da página atualizada:
 * ao abrir o app e a cada mudança na agenda. Vai só dia e hora, nunca quem está marcado.
 */
function Sync() {
  const ref = useRefData()
  const [today] = useState(() => startOfDay(new Date()))
  const apts = useAppointmentsBetween(today, endOfDay(addDays(today, TIMES_DAYS)))
  const blocks = useBlocksFrom(today)
  const times = useMemo(() => (apts.data && blocks.data
    ? pageFreeTimes(new Date(), TIMES_DAYS, apts.data, ref.settings.intervalMinutes, ref.settings.workingHours, blocks.data)
    : null), [apts.data, blocks.data, ref.settings.intervalMinutes, ref.settings.workingHours])

  useEffect(() => {
    if (!times) return
    const key = JSON.stringify(times)
    const space = currentTenant()
    if (sent.get(space) === key) return
    // Espera a agenda parar de mudar (vários toques seguidos viram um envio só)
    const timer = setTimeout(() => {
      sendFreeTimes(times).then(() => sent.set(space, key), () => { /* sem internet: tenta na próxima mudança */ })
    }, 3000)
    return () => clearTimeout(timer)
  }, [times])
  return null
}

export default function FreeTimesSync() {
  const ref = useRefData()
  if (!hasPages || ref.support || !ref.ready || !ref.settings.publicTimes) return null
  return <Sync />
}
