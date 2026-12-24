'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { BellRing, CheckCheck, ChevronRight, PartyPopper, SkipForward } from 'lucide-react'
import type { AppointmentView } from '@/types'
import Sheet from '@/components/ui/Sheet'
import MessageButton from '@/components/clients/MessageButton'
import { useRefData } from '@/lib/refdata'
import { useStatusWrite } from '@/lib/useStatusWrite'
import { formatTime } from '@/lib/utils'
import { toDateInput } from '@/lib/domain/dates'
import { appointmentMessage } from '@/lib/domain/messages'
import { nextToRemind, tomorrowToRemind } from '@/lib/domain/reminders'

interface Progress { skipped: string[]; sent: string[] }

/** Quem foi pulado e a quem a mensagem já foi aberta, só neste aparelho e só até o fim do dia. */
function useProgress(day: string) {
  const key = `blush:lembrar:${day}`
  const [progress, setProgress] = useState<Progress>({ skipped: [], sent: [] })

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as Progress | null
      setProgress(saved && Array.isArray(saved.skipped) && Array.isArray(saved.sent) ? saved : { skipped: [], sent: [] })
      // Os dias anteriores não servem mais
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i)
        if (k?.startsWith('blush:lembrar:') && k !== key) localStorage.removeItem(k)
      }
    } catch { /* sem armazenamento: a fila recomeça ao abrir de novo */ }
  }, [key])

  const update = useCallback((change: (p: Progress) => Progress) => {
    setProgress(p => {
      const next = change(p)
      try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* sem armazenamento */ }
      return next
    })
  }, [key])

  return { progress, update }
}

/**
 * Na tela Hoje: lembra as clientes de amanhã uma de cada vez. Abre a conversa com a mensagem
 * pronta e, quando ela responde, um toque marca Confirmado e passa para a próxima.
 */
export default function RemindTomorrow({ open: appointments, now }: { open: AppointmentView[]; now: Date }) {
  const ref = useRefData()
  const { busy, setStatus } = useStatusWrite()
  const [showing, setShowing] = useState(false)
  const { progress, update } = useProgress(toDateInput(now))

  const queue = useMemo(() => tomorrowToRemind(appointments, now), [appointments, now])
  const current = nextToRemind(queue, progress.skipped)
  // Contando também quem já confirmou nesta rodada, para o "2 de 5" não encolher
  const [total, setTotal] = useState(0)
  useEffect(() => { if (!showing) setTotal(queue.length) }, [showing, queue.length])

  if (queue.length === 0 && !showing) return null

  const left = queue.filter(a => !progress.skipped.includes(a.id)).length
  const position = Math.max(1, total - left + 1)
  const sent = current ? progress.sent.includes(current.id) : false
  const message = current?.client
    ? appointmentMessage(ref.settings.reminderTemplate, { firstName: current.client.firstName, serviceName: current.serviceLabel, date: current.date, now })
    : undefined

  const skip = (apt: AppointmentView) => update(p => ({ ...p, skipped: [...p.skipped, apt.id] }))
  const confirm = (apt: AppointmentView) => setStatus(apt, 'CONFIRMED', `${apt.clientLabel} confirmada`)

  return (
    <>
      <button type="button" className="card mt-4 p-4 flex items-center gap-3 w-full text-left" onClick={() => { setTotal(queue.length); setShowing(true) }}>
        <span className="w-11 h-11 rounded-2xl bg-soft text-brand flex items-center justify-center shrink-0">
          <BellRing size={22} aria-hidden />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-semibold">Lembrar as clientes de amanhã</span>
          <span className="block text-[15px] text-muted">
            {queue.length} sem confirmar
            {left < queue.length && ` · ${queue.length - left} ${queue.length - left === 1 ? 'pulada' : 'puladas'}`}
          </span>
        </span>
        <ChevronRight size={20} className="text-muted shrink-0" aria-hidden />
      </button>

      <Sheet
        open={showing}
        onClose={() => setShowing(false)}
        title="Lembrar amanhã"
        subtitle={current ? `${position} de ${Math.max(total, position)}` : undefined}
        footer={current ? (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-outline" onClick={() => skip(current)}>
              <SkipForward size={20} /> Próxima
            </button>
            <button type="button" className="btn-primary" disabled={!!busy} onClick={() => confirm(current)}>
              <CheckCheck size={20} /> Confirmou
            </button>
          </div>
        ) : (
          <button type="button" className="btn-primary w-full" onClick={() => setShowing(false)}>Fechar</button>
        )}
      >
        {current ? (
          <div className="grid gap-4">
            <div>
              <p className="font-display text-[34px] font-semibold num leading-none">{formatTime(current.date)}</p>
              <p className="text-[19px] font-semibold leading-snug break-words mt-2">{current.clientLabel}</p>
              <p className="text-[15px] text-muted break-words">{current.serviceLabel}</p>
            </div>
            {message && <p className="rounded-2xl bg-soft px-3 py-2 text-[15px] break-words">{message}</p>}
            <div onClickCapture={() => update(p => (p.sent.includes(current.id) ? p : { ...p, sent: [...p.sent, current.id] }))}>
              <MessageButton
                client={current.client}
                message={message}
                variant={sent ? 'soft' : 'primary'}
                className="w-full"
                label={sent ? 'Abrir a conversa de novo' : 'Mandar lembrete'}
              />
            </div>
            <p className="text-[15px] text-muted">
              {sent ? 'Quando ela responder, toque em "Confirmou". Se ainda não respondeu, passe para a próxima.' : 'A conversa abre com a mensagem pronta. Depois é só voltar ao Blush.'}
            </p>
          </div>
        ) : (
          <div className="text-center py-6">
            <PartyPopper size={40} className="mx-auto text-brand" aria-hidden />
            <p className="font-semibold text-[19px] mt-3">Pronto, todas lembradas</p>
            <p className="text-[15px] text-muted mt-1">
              {queue.length === 0 ? 'Todas as clientes de amanhã já confirmaram.' : `${queue.length} ainda sem confirmar. Elas continuam no cartão até confirmarem.`}
            </p>
            {queue.length > 0 && (
              <button type="button" className="btn-soft mt-4" onClick={() => update(p => ({ ...p, skipped: [] }))}>Passar por elas de novo</button>
            )}
          </div>
        )}
      </Sheet>
    </>
  )
}
