'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CalendarCheck, ChevronRight, Globe, X } from 'lucide-react'
import type { Client } from '@/types'
import Sheet from '@/components/ui/Sheet'
import MessageButton from '@/components/clients/MessageButton'
import { useToast } from '@/app/providers'
import { ConflictError, createClient, errorMessage, saveAppointment } from '@/lib/firestore'
import { hasPages, loadRequests, removeRequest } from '@/lib/pages'
import { setBadge } from '@/lib/notices'
import { useRefData } from '@/lib/refdata'
import { formatCurrency } from '@/lib/utils'
import { maskPhone } from '@/lib/contact'
import { fullName } from '@/lib/domain/clients'
import { acceptedMessage, declinedMessage, splitName, type BookingRequest } from '@/lib/domain/booking'
import { whatsappNumber } from '@/lib/domain/messages'
import { timeParts } from '@/lib/domain/publicTimes'

/** Busca de novo no máximo a cada 2 minutos (cada busca passa pelo servidor e confere o login) */
const REFRESH_MS = 120_000

interface Answered { request: BookingRequest; accepted: boolean; client: Client }

const whenText = (at: string) => {
  const p = timeParts(at)
  return { when: `${p.longWeekday}, ${p.date}`, time: p.time, label: `${p.weekday}, ${p.date} · ${p.time}` }
}

/**
 * Tela Hoje: pedidos de horário que chegaram pela Minha página. Aceitar cria a cliente (se for nova)
 * e o atendimento; recusar só apaga o pedido. Nos dois casos, o WhatsApp abre com a resposta pronta.
 */
export default function PageRequests() {
  const ref = useRefData()
  const { addToast } = useToast()
  const enabled = hasPages && ref.settings.pageBooking && !ref.support
  const [requests, setRequests] = useState<BookingRequest[]>([])
  const [answered, setAnswered] = useState<Answered[]>([])
  const [showing, setShowing] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const last = useRef(0)

  const refresh = useCallback(async (force = false) => {
    if (!enabled || (!force && Date.now() - last.current < REFRESH_MS)) return
    last.current = Date.now()
    try { setRequests((await loadRequests()).pedidos) } catch { /* sem internet: tenta na próxima vez */ }
  }, [enabled])

  // O número no ícone do app acompanha os pedidos esperando resposta
  useEffect(() => { if (enabled && last.current > 0) setBadge(requests.length) }, [enabled, requests])

  useEffect(() => {
    refresh(true)
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  if (!enabled || (requests.length === 0 && answered.length === 0)) return null

  const findClient = (r: BookingRequest) => {
    const number = whatsappNumber(r.phone)
    return ref.clients.find(c => !c.anonymizedAt && number && whatsappNumber(c.phone) === number) ?? null
  }

  const answer = async (r: BookingRequest, accept: boolean) => {
    setBusy(r.id)
    try {
      let client = findClient(r)
      if (accept) {
        if (!client) {
          const { firstName, lastName } = splitName(r.name)
          const input = {
            firstName, lastName, contactType: 'whatsapp' as const, phone: maskPhone(r.phone), instagram: '', facebook: '',
            birthday: '', skinType: '', allergies: '', preferences: '', notes: '', healthConsent: false,
          }
          const { id } = await createClient(input)
          client = { id, ...input, createdAt: null, updatedAt: null }
        }
        const service = ref.servicesById.get(r.serviceId)
        await saveAppointment({
          clientId: client.id, clientName: fullName(client), serviceId: r.serviceId, serviceName: service?.name ?? r.serviceName,
          services: null, paymentMethodId: null, date: new Date(Date.parse(r.at)), value: service?.price ?? r.price ?? 0, deposit: 0,
          duration: service?.duration ?? null, notes: r.note ? `Pela página: ${r.note}` : 'Pedido pela página', status: 'SCHEDULED',
        }, { intervalMinutes: ref.settings.intervalMinutes })
      }
      setRequests((await removeRequest(r.id)).pedidos)
      const shown = client ?? ({ id: '', ...splitName(r.name), phone: maskPhone(r.phone), contactType: 'whatsapp', createdAt: null, updatedAt: null } as Client)
      setAnswered(list => [{ request: r, accepted: accept, client: shown }, ...list])
      addToast('success', accept ? 'Pedido aceito: o atendimento está na agenda' : 'Pedido recusado')
    } catch (err) {
      addToast('error', err instanceof ConflictError ? 'Esse horário já está ocupado na agenda. Recuse o pedido ou remarque depois.' : errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <button type="button" className="card mt-4 p-4 flex items-center gap-3 w-full text-left ring-2 ring-brand/40" onClick={() => setShowing(true)}>
        <span className="w-11 h-11 rounded-2xl bg-soft text-brand flex items-center justify-center shrink-0">
          <Globe size={22} aria-hidden />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-semibold">{requests.length === 1 ? 'Pedido' : 'Pedidos'} pela sua página</span>
          <span className="block text-[15px] text-muted">
            {requests.length ? `${requests.length} esperando resposta` : 'Avise as clientes no WhatsApp'}
          </span>
        </span>
        <ChevronRight size={20} className="text-muted shrink-0" aria-hidden />
      </button>

      <Sheet open={showing} onClose={() => setShowing(false)} title="Pedidos pela página" subtitle="O horário só fica marcado quando você aceita.">
        <div className="grid gap-3">
          {answered.map(({ request: r, accepted, client }) => {
            const w = whenText(r.at)
            const message = accepted
              ? acceptedMessage({ firstName: client.firstName, serviceName: r.serviceName, when: w.when, time: w.time })
              : declinedMessage({ firstName: client.firstName, when: w.when, time: w.time })
            return (
              <div key={r.id} className="rounded-2xl border border-line p-4 space-y-3">
                <div className="flex items-start gap-2">
                  <p className="flex-1 min-w-0 break-words">
                    <strong>{accepted ? 'Aceito' : 'Recusado'}</strong>: {r.name} · {w.label}
                  </p>
                  <button type="button" className="icon-btn -mr-2 -mt-2" aria-label="Fechar aviso" onClick={() => setAnswered(list => list.filter(a => a.request.id !== r.id))}>
                    <X size={18} />
                  </button>
                </div>
                <MessageButton client={client} message={message} variant="primary" className="w-full" label={accepted ? 'Confirmar no WhatsApp' : 'Avisar no WhatsApp'} />
              </div>
            )
          })}
          {requests.map(r => {
            const w = whenText(r.at)
            const known = findClient(r)
            return (
              <div key={r.id} className="rounded-2xl border border-line p-4 space-y-2">
                <p className="eyebrow text-brand">{w.label}</p>
                <p className="text-[19px] font-semibold leading-snug break-words">{r.name}</p>
                <p className="text-[15px] text-muted break-words">
                  {r.serviceName}{r.price !== null ? ` · ${formatCurrency(r.price)}` : ''} · {maskPhone(r.phone)}
                </p>
                <p className="text-[14px] text-muted">{known ? `Já é sua cliente: ${fullName(known)}` : 'Cliente nova: o cadastro é criado ao aceitar.'}</p>
                {r.note && <p className="rounded-2xl bg-soft px-3 py-2 text-[15px] break-words">{r.note}</p>}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button type="button" className="btn-outline" disabled={!!busy} onClick={() => answer(r, false)}>Recusar</button>
                  <button type="button" className="btn-primary" aria-busy={busy === r.id} disabled={!!busy} onClick={() => answer(r, true)}>
                    <CalendarCheck size={20} /> Aceitar
                  </button>
                </div>
              </div>
            )
          })}
          {requests.length === 0 && <p className="text-[15px] text-muted text-center py-2">Nenhum pedido esperando.</p>}
        </div>
      </Sheet>
    </>
  )
}
