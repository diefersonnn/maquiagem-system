'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Ban, CalendarClock, Check, CheckCheck, ChevronRight, QrCode, RotateCcw, UserX } from 'lucide-react'
import type { AppointmentStatus, AppointmentView } from '@/types'
import Sheet from '@/components/ui/Sheet'
import { Loading } from '@/components/ui/bits'
import ClientContact from '@/components/clients/ClientContact'
import MessageButton from '@/components/clients/MessageButton'
import PixDepositSheet from './PixDepositSheet'
import { useAppointment, useClientAppointments, useClientPackages } from '@/lib/live'
import { syncFromView, toView, useRefData } from '@/lib/refdata'
import { deleteAppointment, setAppointmentPayment } from '@/lib/firestore'
import { useNow } from '@/lib/hooks'
import { useStatusWrite } from '@/lib/useStatusWrite'
import { formatCurrency, formatTime } from '@/lib/utils'
import { packageProgress } from '@/lib/domain/packages'
import { getClientContact, getContactOption } from '@/lib/contact'
import { longDay } from '@/lib/domain/dates'
import { remaining } from '@/lib/domain/finance'
import { appointmentMessage } from '@/lib/domain/messages'
import { isOpen } from '@/lib/domain/status'
import { capitalize } from '@/lib/domain/text'
import StatusTag from './StatusTag'
import { HoldButton } from '@/components/ui/HoldButton'
import { useGoogleConnected } from '@/components/layout/GoogleSync'
import { rememberDeleted } from '@/lib/googleCalendar'

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <span className="text-muted shrink-0">{label}</span>
      <span className="text-right font-medium min-w-0 break-words">{children}</span>
    </div>
  )
}

/** Detalhe do atendimento: Feito e Faltou a um toque, lembrete, Confirmou e Remarcar. */
export default function AppointmentSheet({
  id, onClose, onEdit,
}: {
  id: string
  onClose: () => void
  onEdit: (apt: AppointmentView, focus?: 'date') => void
}) {
  const ref = useRefData()
  const google = useGoogleConnected()
  const now = useNow()
  const { busy, run, setStatus } = useStatusWrite()
  const { data, loading } = useAppointment(id)
  const [askDeposit, setAskDeposit] = useState(false)
  const view = data ? toView(data, ref) : null
  // Sessão de pacote: qual é e quantas faltam
  const packageClient = data?.packageId ? data.clientId : null
  const packages = useClientPackages(packageClient)
  const clientApts = useClientAppointments(packageClient)
  const pkg = packages.data?.find(p => p.id === data?.packageId) ?? null
  const progress = pkg && clientApts.data ? packageProgress(pkg, clientApts.data, now) : null
  const sessionNumber = pkg && clientApts.data && data
    ? [...clientApts.data].filter(a => a.packageId === pkg.id && a.status !== 'CANCELLED' && a.status !== 'NO_SHOW')
      .sort((a, b) => a.date.getTime() - b.date.getTime()).findIndex(a => a.id === data.id) + 1
    : 0

  // Excluído (aqui ou em outro aparelho): fecha
  useEffect(() => {
    if (!loading && data === null) onClose()
  }, [loading, data, onClose])

  if (!view) {
    return <Sheet open onClose={onClose} title="Atendimento"><Loading /></Sheet>
  }

  const changeStatus = async (status: AppointmentStatus, done: string, close = false) => {
    const ok = await setStatus(view, status, done)
    if (ok && close) onClose()
  }

  const open = isOpen(view.status)
  const passed = view.date.getTime() < now.getTime()
  const contactLabel = getContactOption(getClientContact(view.client).type).label
  const reminder = view.client
    ? appointmentMessage(ref.settings.reminderTemplate, { firstName: view.client.firstName, serviceName: view.serviceLabel, date: view.date, now })
    : undefined

  return (
    <Sheet
      open
      onClose={onClose}
      title={view.clientLabel}
      subtitle={`${capitalize(longDay(view.date))} · ${formatTime(view.date)}`}
      footer={
        <div className="flex gap-2">
          <button type="button" className="btn-outline flex-1" onClick={() => onEdit(view)}>Editar</button>
          <HoldButton
            className="btn-danger"
            disabled={!!busy}
            busy={busy === 'delete'}
            hint="Segure o botão para excluir o atendimento. A receita dele também sai do Caixa."
            onConfirm={async () => {
              // Sai do Google também, mesmo que outro aparelho tenha mandado o evento
              if (google) rememberDeleted(view.id, view.date)
              if (await run('delete', () => deleteAppointment(view.id), 'Atendimento excluído')) onClose()
            }}
          >
            Excluir
          </HoldButton>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center gap-2 min-h-12">
          {open && passed ? <span className="tag bg-goldbg text-goldink">Sem desfecho</span> : <StatusTag status={view.status} />}
          {view.client && (
            <Link href={`/cliente?id=${view.clientId}`} onClick={onClose} className="ml-auto inline-flex items-center gap-1 min-h-12 px-2 text-brand font-semibold">
              Ver ficha <ChevronRight size={18} />
            </Link>
          )}
        </div>

        {open && (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-primary" disabled={!!busy} onClick={() => changeStatus('COMPLETED', 'Feito! A receita entrou no Caixa', true)}>
              <Check size={20} /> Feito
            </button>
            <button type="button" className="btn-outline" disabled={!!busy} onClick={() => changeStatus('NO_SHOW', 'Marcado como Faltou', true)}>
              <UserX size={20} /> Faltou
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-line px-4 divide-y divide-line">
          <InfoRow label="Serviço">{view.serviceLabel}</InfoRow>
          <InfoRow label="Valor"><span className="num">{formatCurrency(view.value)}</span></InfoRow>
          {pkg && progress && (
            <InfoRow label="Pacote">
              <span className={progress.ending || progress.finished ? 'text-goldink' : ''}>
                {sessionNumber > 0 ? `${sessionNumber}ª de ${pkg.total}` : `${pkg.total}x ${pkg.serviceName}`}
                {progress.finished ? ' · pacote concluído' : ` · ${progress.left === 1 ? 'falta 1' : `faltam ${progress.left}`}`}
              </span>
            </InfoRow>
          )}
          {view.deposit > 0 && (
            <InfoRow label="Sinal">
              <span className="num">{formatCurrency(view.deposit)} pago · falta {formatCurrency(remaining(view))}</span>
            </InfoRow>
          )}
          <InfoRow label="Contato"><ClientContact client={view.client} /></InfoRow>
          {view.client?.allergies && <InfoRow label="Alergias"><span className="text-goldink">{view.client.allergies}</span></InfoRow>}
          {view.notes && <InfoRow label="Observação"><span className="whitespace-pre-line">{view.notes}</span></InfoRow>}
        </div>

        <div className="space-y-2">
          <p className="label mb-0">Forma de pagamento</p>
          <div className="flex flex-wrap gap-2">
            {ref.activePaymentMethods.map(p => (
              <button
                key={p.id}
                type="button"
                className="chip"
                aria-pressed={view.paymentMethodId === p.id}
                disabled={!!busy}
                onClick={() => run('pm', () => setAppointmentPayment(syncFromView(view), p.id), `Pagamento: ${p.name}`)}
              >
                {p.name}
              </button>
            ))}
            {view.paymentMethodId && !ref.activePaymentMethods.some(p => p.id === view.paymentMethodId) && (
              <span className="chip bg-brand border-brand text-onbrand">{ref.methodName(view.paymentMethodId)}</span>
            )}
            <button
              type="button"
              className="chip"
              aria-pressed={view.paymentMethodId === null}
              disabled={!!busy}
              onClick={() => run('pm', () => setAppointmentPayment(syncFromView(view), null), 'Pagamento a definir')}
            >
              Depois
            </button>
          </div>
        </div>

        {open ? (
          <div className="grid gap-2">
            {!passed && (
              <MessageButton client={view.client} message={reminder} label={`Lembrar no ${contactLabel}`} />
            )}
            {ref.settings.pix && view.deposit === 0 && view.value > 0 && !passed && (
              <button type="button" className="btn-soft" onClick={() => setAskDeposit(true)}>
                <QrCode size={20} /> Pedir sinal por Pix
              </button>
            )}
            {view.status === 'SCHEDULED' && !passed && (
              <button type="button" className="btn-soft" disabled={!!busy} onClick={() => changeStatus('CONFIRMED', 'Confirmado')}>
                <CheckCheck size={20} /> Ela confirmou
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn-outline" onClick={() => onEdit(view, 'date')}>
                <CalendarClock size={20} /> Remarcar
              </button>
              <HoldButton
                className="btn-outline"
                disabled={!!busy}
                hint="Segure o botão para cancelar o atendimento."
                onConfirm={() => changeStatus('CANCELLED', 'Atendimento cancelado', true)}
              >
                <Ban size={20} /> Cancelar
              </HoldButton>
            </div>
          </div>
        ) : (
          <button type="button" className="btn-ghost w-full" disabled={!!busy} onClick={() => changeStatus('SCHEDULED', 'Voltou para Agendado')}>
            <RotateCcw size={20} /> Voltar para Agendado
          </button>
        )}
      </div>
      {askDeposit && <PixDepositSheet apt={view} now={now} onClose={() => setAskDeposit(false)} />}
    </Sheet>
  )
}
