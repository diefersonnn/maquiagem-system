'use client'

import { Suspense, useMemo } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { addDays, endOfDay, isSameDay, startOfDay } from 'date-fns'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, ClipboardCheck, UserX } from 'lucide-react'
import type { AppointmentStatus, AppointmentView } from '@/types'
import PageHeader from '@/components/layout/PageHeader'
import { EmptyState, ErrorState, Loading, SectionTitle } from '@/components/ui/bits'
import { useAgendaActions } from '@/components/appointments/AgendaActions'
import { useToast } from '@/app/providers'
import { useAppointmentsBetween, useOpenAppointments } from '@/lib/live'
import { syncFromView, useAppointmentViews, useRefData } from '@/lib/refdata'
import { setAppointmentPayment, setAppointmentStatus } from '@/lib/firestore'
import { useNow } from '@/lib/hooks'
import { useWrite } from '@/lib/useWrite'
import { cn, formatCurrency, formatTime } from '@/lib/utils'
import { longDay, parseDateInput, relativeDay, toDateInput } from '@/lib/domain/dates'
import { dayCloseSummary, remaining } from '@/lib/domain/finance'
import { capitalize, plural } from '@/lib/domain/text'
import { HoldButton } from '@/components/ui/HoldButton'

const DONE_MESSAGE: Record<AppointmentStatus, string> = {
  COMPLETED: 'Feito! A receita entrou no Caixa',
  NO_SHOW: 'Marcado como Faltou',
  SCHEDULED: 'Desmarcado: voltou para Agendado',
  CONFIRMED: 'Confirmado',
  CANCELLED: 'Cancelado',
}

/** Uma linha do fechamento: Feito, Faltou e a forma de pagamento (ou Remarcar), um toque cada. */
function CloseRow({ apt, now, otherDay }: { apt: AppointmentView; now: Date; otherDay?: boolean }) {
  const ref = useRefData()
  const { editAppointment, showAppointment } = useAgendaActions()
  const { busy, run } = useWrite()

  const setStatus = (status: AppointmentStatus) =>
    run(status, () => setAppointmentStatus(syncFromView(apt), status), DONE_MESSAGE[status])
  // Tocar de novo no que já está marcado desfaz
  const toggle = (status: 'COMPLETED' | 'NO_SHOW') => setStatus(apt.status === status ? 'SCHEDULED' : status)

  const methods = ref.activePaymentMethods.some(p => p.id === apt.paymentMethodId) || !apt.paymentMethodId
    ? ref.activePaymentMethods
    : [...ref.activePaymentMethods, ...ref.paymentMethods.filter(p => p.id === apt.paymentMethodId)]
  const showPayment = apt.status === 'COMPLETED' || otherDay

  const details = [otherDay ? relativeDay(apt.date, now) : null, formatTime(apt.date), apt.serviceLabel]

  return (
    <div className="px-4 py-3 space-y-2.5">
      <button type="button" className="block w-full text-left" onClick={() => showAppointment(apt.id)}>
        <span className="flex items-start justify-between gap-3 font-semibold">
          <span className="line-clamp-2 break-words min-w-0">{apt.clientLabel}</span>
          <span className="num shrink-0">{formatCurrency(remaining(apt))}</span>
        </span>
        <span className="line-clamp-2 break-words text-[14px] text-muted">{details.filter(Boolean).join(' · ')}</span>
        {apt.deposit > 0 && <span className="block text-[14px] text-muted">Sinal de {formatCurrency(apt.deposit)} já abatido</span>}
      </button>
      <div className={cn('grid gap-2', showPayment ? 'grid-cols-2' : 'grid-cols-3')}>
        <button type="button" className="chip px-2" aria-pressed={apt.status === 'COMPLETED'} disabled={!!busy} onClick={() => toggle('COMPLETED')}>
          <Check size={18} /> Feito
        </button>
        <button type="button" className="chip px-2" aria-pressed={apt.status === 'NO_SHOW'} disabled={!!busy} onClick={() => toggle('NO_SHOW')}>
          <UserX size={18} /> Faltou
        </button>
        {showPayment ? (
          <div className="relative col-span-2">
            <span aria-hidden className="absolute left-4 top-1/2 -translate-y-1/2 text-[15px] text-muted pointer-events-none">Pagamento</span>
            <select
              className="select pl-[108px] font-semibold truncate"
              value={apt.paymentMethodId ?? ''}
              disabled={!!busy}
              aria-label={`Forma de pagamento de ${apt.clientLabel}`}
              onChange={e => {
                const id = e.target.value || null
                run('pm', () => setAppointmentPayment(syncFromView(apt), id), id ? `Pagamento: ${ref.methodName(id)}` : 'Pagamento a definir')
              }}
            >
              <option value="">A definir</option>
              {methods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        ) : (
          <button type="button" className="chip px-2" onClick={() => editAppointment(apt, 'date')}>Remarcar</button>
        )}
      </div>
    </div>
  )
}

function CloseDay() {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const now = useNow()
  const ref = useRefData()
  const { addToast } = useToast()

  const dateParam = params.get('date') ?? ''
  const todayKey = toDateInput(now)
  const [start, end] = useMemo(() => {
    const d = parseDateInput(dateParam) ?? parseDateInput(todayKey) ?? new Date()
    return [startOfDay(d), endOfDay(d)]
  }, [dateParam, todayKey])
  const isToday = isSameDay(start, now)

  const dayQuery = useAppointmentsBetween(start, end)
  const openQuery = useOpenAppointments()
  const day = useAppointmentViews(dayQuery.data)
  const open = useAppointmentViews(openQuery.data)

  const list = useMemo(() => (day ?? []).filter(a => a.status !== 'CANCELLED'), [day])
  const summary = useMemo(() => dayCloseSummary(list, ref.methodName), [list, ref.methodName])
  // Pendentes de outros dias (os parados de setembro e outubro entram aqui), do mais recente ao mais antigo
  const pending = useMemo(() => (open ?? [])
    .filter(a => a.date.getTime() < startOfDay(now).getTime() && !isSameDay(a.date, start))
    .sort((a, b) => b.date.getTime() - a.date.getTime()), [open, now, start])

  const goDay = (d: Date) => {
    const qs = isSameDay(d, new Date()) ? '' : `?date=${toDateInput(d)}`
    router.replace(`${pathname}${qs}`, { scroll: false })
  }

  const left = summary.total - summary.marked
  const finish = () => {
    addToast('success', `Dia fechado: ${formatCurrency(summary.received)} recebidos`)
    router.push('/dashboard')
  }

  return (
    <>
      <PageHeader
        before={
          <Link href="/dashboard" className="icon-btn -ml-3 mt-1" aria-label="Voltar para Hoje">
            <ArrowLeft size={22} />
          </Link>
        }
        title="Fechar o dia"
        subtitle={capitalize(longDay(start))}
      />

      <div className="flex items-center justify-between -mx-2 -mt-2 mb-2">
        <button type="button" className="btn-ghost px-3" onClick={() => goDay(addDays(start, -1))}>
          <ChevronLeft size={20} /> Dia anterior
        </button>
        {!isToday && <button type="button" className="btn-ghost px-3 text-brand" onClick={() => goDay(now)}>Hoje</button>}
        <button type="button" className="btn-ghost px-3" onClick={() => goDay(addDays(start, 1))}>
          Próximo <ChevronRight size={20} />
        </button>
      </div>

      {dayQuery.error ? (
        <ErrorState />
      ) : day === undefined ? (
        <Loading className="py-10" />
      ) : list.length === 0 ? (
        <div className="card">
          <EmptyState icon={ClipboardCheck} title="Nenhum atendimento neste dia" text={pending.length ? 'Veja abaixo os de outros dias que ficaram sem desfecho.' : undefined} />
        </div>
      ) : (
        <>
          <p className="px-1 mb-1.5 text-[15px] text-muted">
            <strong className="font-semibold text-ink num">{summary.marked} de {summary.total}</strong> {summary.total === 1 ? 'marcado' : 'marcados'}
          </p>
          <div className="card overflow-hidden divide-y divide-line">
            {list.map(a => <CloseRow key={a.id} apt={a} now={now} />)}
          </div>

          <section className="card p-5 mt-4" aria-label="Resumo do dia">
            <p className="text-[15px] text-muted">{isToday ? 'Recebido hoje' : 'Recebido no dia'}</p>
            <p className="text-[34px] font-semibold leading-tight">{formatCurrency(summary.received)}</p>
            {(summary.byMethod.length > 0 || summary.depositsBefore > 0) && (
              <p className="text-[15px] text-muted mt-1">
                {[
                  ...summary.byMethod.map(m => `${m.name} ${formatCurrency(m.value)}`),
                  summary.depositsBefore > 0 ? `mais ${formatCurrency(summary.depositsBefore)} de sinal antes` : null,
                ].filter(Boolean).join(' · ')}
              </p>
            )}
            {left > 0 ? (
              <HoldButton
                className="btn-primary w-full mt-4"
                hint={`Ainda ${left === 1 ? 'falta 1 atendimento' : `faltam ${left} atendimentos`} sem marcar. Para concluir mesmo assim, segure o botão.`}
                onConfirm={finish}
              >
                <ClipboardCheck size={20} /> Concluir o dia
              </HoldButton>
            ) : (
              <button type="button" className="btn-primary w-full mt-4" onClick={finish}>
                <ClipboardCheck size={20} /> Concluir o dia
              </button>
            )}
          </section>
        </>
      )}

      {pending.length > 0 && (
        <>
          <SectionTitle>
            {`De outros dias · ${pending.length} sem desfecho`}
          </SectionTitle>
          <p className="text-[15px] text-muted -mt-1 mb-3">
            Ficaram como Agendado depois da data. Marque o que aconteceu: Feito lança a receita no Caixa, na data do atendimento.
          </p>
          <div className="card overflow-hidden divide-y divide-line">
            {pending.map(a => <CloseRow key={a.id} apt={a} now={now} otherDay />)}
          </div>
          <p className="text-[14px] text-muted mt-2">
            {plural(pending.length, 'atendimento', 'atendimentos')} · {formatCurrency(pending.reduce((s, a) => s + remaining(a), 0))} em aberto
          </p>
        </>
      )}
      {openQuery.loading && <Loading className="py-6" label="Procurando pendentes…" />}
    </>
  )
}

export default function CloseDayPage() {
  return (
    <Suspense fallback={<Loading />}>
      <CloseDay />
    </Suspense>
  )
}
