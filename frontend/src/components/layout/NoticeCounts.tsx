'use client'

import { useEffect, useMemo, useState } from 'react'
import { useOpenAppointments } from '@/lib/live'
import { currentSubscription, sendCounts } from '@/lib/notices'
import { currentTenant } from '@/lib/paths'
import { useRefData } from '@/lib/refdata'
import { dayCounts } from '@/lib/domain/notices'

/** Avisado por Ajustes › Avisos no celular quando liga ou desliga neste aparelho. */
export const NOTICES_CHANGED = 'blush:avisos'

/**
 * Com os avisos ligados neste aparelho, mantém no servidor quantas clientes sem confirmar há em cada
 * um dos próximos dias, para o aviso das 9h. Usa os atendimentos em aberto que a tela Hoje já lê.
 */
function Counts() {
  const open = useOpenAppointments()
  // Muda só na virada do dia
  const [day, setDay] = useState(() => new Date().toDateString())
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') setDay(new Date().toDateString()) }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])
  const counts = useMemo(() => (open.data ? dayCounts(open.data, new Date(day)) : null), [open.data, day])

  useEffect(() => {
    if (!counts) return
    // Espera a agenda parar de mudar (vários toques seguidos viram um envio só)
    const timer = setTimeout(() => {
      sendCounts(counts, currentTenant()).catch(() => { /* sem internet: tenta na próxima mudança */ })
    }, 3000)
    return () => clearTimeout(timer)
  }, [counts])
  return null
}

export default function NoticeCounts() {
  const ref = useRefData()
  const [on, setOn] = useState(false)
  useEffect(() => {
    const check = () => { currentSubscription().then(sub => setOn(!!sub), () => setOn(false)) }
    check()
    window.addEventListener(NOTICES_CHANGED, check)
    return () => window.removeEventListener(NOTICES_CHANGED, check)
  }, [])
  if (!on || ref.support || !ref.ready) return null
  return <Counts />
}
