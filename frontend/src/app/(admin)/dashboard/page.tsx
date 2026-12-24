'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { addDays, endOfDay, startOfDay } from 'date-fns'
import { AlertTriangle, Cake, CalendarPlus, Check, ChevronRight, ClipboardCheck, Sun } from 'lucide-react'
import type { AppointmentView } from '@/types'
import PageHeader from '@/components/layout/PageHeader'
import { EmptyState, ListSkeleton, SectionTitle } from '@/components/ui/bits'
import AppointmentRow from '@/components/appointments/AppointmentRow'
import { useAgendaActions } from '@/components/appointments/AgendaActions'
import MessageButton from '@/components/clients/MessageButton'
import RemindTomorrow from '@/components/appointments/RemindTomorrow'
import PageRequests from '@/components/appointments/PageRequests'
import BackupReminder from '@/components/settings/BackupReminder'
import LowStockNotice from '@/components/finance/LowStockNotice'
import StarterNotice from '@/components/layout/StarterNotice'
import { useAuth } from '@/hooks/useAuth'
import { useAppointmentsBetween, useOpenAppointments } from '@/lib/live'
import { useAppointmentViews, useRefData } from '@/lib/refdata'
import { useNow } from '@/lib/hooks'
import { useStatusWrite } from '@/lib/useStatusWrite'
import { endTime, formatCurrency, formatTime } from '@/lib/utils'
import { fullName, isBirthdayToday } from '@/lib/domain/clients'
import { greetingTitle, longDay, parseDateInput, toDateInput, untilLabel } from '@/lib/domain/dates'
import { dayCloseSummary, expectedTotal, remaining } from '@/lib/domain/finance'
import { appointmentMessage, fillTemplate } from '@/lib/domain/messages'
import { isActive, isOpen } from '@/lib/domain/status'
import { capitalize } from '@/lib/domain/text'

const HOUR = 3_600_000

function List({ items, now, onOpen, showDay }: { items: AppointmentView[]; now: Date; onOpen: (id: string) => void; showDay?: boolean }) {
  return (
    <div className="card overflow-hidden divide-y divide-line animate-fade-in">
      {items.map(a => <AppointmentRow key={a.id} apt={a} now={now} onOpen={() => onOpen(a.id)} showDay={showDay} />)}
    </div>
  )
}

/** Atendimentos de outros dias que ficaram como Agendado, numa linha. */
function PendingNotice({ count, onlyYesterday, className }: { count: number; onlyYesterday: boolean; className: string }) {
  if (count === 0) return null
  return (
    <Link href="/close-day" className={`card min-h-12 px-4 py-2.5 flex items-center gap-3 bg-goldbg text-goldink font-semibold shadow-none ${className}`}>
      <AlertTriangle size={20} className="shrink-0" aria-hidden />
      <span className="flex-1 min-w-0">{count} de {onlyYesterday ? 'ontem' : 'outros dias'} sem desfecho</span>
      <ChevronRight size={18} className="shrink-0" aria-hidden />
    </Link>
  )
}

/** Hoje: a próxima cliente em destaque, logo no começo, e depois a agenda do dia. */
export default function TodayPage() {
  const now = useNow()
  const { user } = useAuth()
  const ref = useRefData()
  const { showAppointment, newAppointment } = useAgendaActions()
  const { busy, setStatus } = useStatusWrite()

  // Muda só na virada do dia
  const dayKey = toDateInput(now)
  const [start, end] = useMemo(() => {
    const d = parseDateInput(dayKey) as Date
    return [startOfDay(d), endOfDay(d)]
  }, [dayKey])

  const todayQuery = useAppointmentsBetween(start, end)
  const openQuery = useOpenAppointments()
  const today = useAppointmentViews(todayQuery.data)
  const open = useAppointmentViews(openQuery.data)

  const day = useMemo(() => {
    const list = today ?? []
    const counted = list.filter(a => isActive(a.status))
    const next = list.find(a => isOpen(a.status) && a.date.getTime() >= now.getTime() - HOUR) ?? null
    const idx = next ? list.indexOf(next) : list.length
    return {
      list,
      count: counted.length,
      expected: expectedTotal(list),
      unconfirmed: list.filter(a => a.status === 'SCHEDULED' && a.date.getTime() >= now.getTime()).length,
      next,
      earlier: list.slice(0, idx),
      later: next ? list.slice(idx + 1) : [],
      close: dayCloseSummary(list, ref.methodName),
      allStarted: counted.length > 0 && counted.every(a => a.date.getTime() <= now.getTime()),
    }
  }, [today, now, ref.methodName])

  const pending = useMemo(() => {
    const before = (open ?? []).filter(a => a.date.getTime() < start.getTime())
    const yesterday = startOfDay(addDays(start, -1)).getTime()
    return { count: before.length, onlyYesterday: before.length > 0 && before.every(a => a.date.getTime() >= yesterday) }
  }, [open, start])

  const upcoming = useMemo(
    () => (open ?? []).filter(a => a.date.getTime() > end.getTime()).sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, 10),
    [open, end],
  )

  const birthdays = useMemo(() => ref.clients.filter(c => isBirthdayToday(c.birthday, now)), [ref.clients, now])

  const next = day.next

  return (
    <>
      {/* A saudação é menor que os outros títulos: o nome inteiro cabe, e o próximo atendimento fica à vista */}
      <PageHeader
        eyebrow={<span className="block truncate font-semibold text-brand lg:hidden">{ref.tenant.name}</span>}
        title={<span className="block text-[23px] leading-[1.2]">{greetingTitle(now, ref.support ? '' : user?.name ?? '')}</span>}
        subtitle={capitalize(longDay(now))}
      />

      <p className="-mt-2 text-[15px]">
        <span className="whitespace-nowrap"><strong className="num">{day.count}</strong> hoje</span>{' · '}
        <span className="whitespace-nowrap"><strong className="num">{formatCurrency(day.expected)}</strong> {day.expected === 1 ? 'previsto' : 'previstos'}</span>
        {day.unconfirmed > 0 && (
          <>{' · '}<span className="whitespace-nowrap text-brand"><strong className="num">{day.unconfirmed}</strong> sem confirmar</span></>
        )}
      </p>

      {/* Com atendimento a seguir, ele vem primeiro e os primeiros passos descem */}
      {!next && <StarterNotice />}
      <PageRequests />

      {!todayQuery.loading && !next && <PendingNotice {...pending} className="mt-4" />}

      {todayQuery.loading ? (
        <ListSkeleton className="mt-4" />
      ) : day.list.length === 0 ? (
        <div className="card mt-4">
          <EmptyState
            icon={Sun}
            title="Nenhum atendimento hoje"
            text={upcoming.length ? 'Aproveite para chamar de volta quem sumiu.' : 'A agenda está livre.'}
            action={<button type="button" className="btn-primary" onClick={() => newAppointment()}><CalendarPlus size={20} /> Agendar</button>}
          />
        </div>
      ) : (
        <>
          {next && (
            <section className="card mt-3 p-4 sm:p-5 animate-fade-in" aria-label="Próximo atendimento">
              <button type="button" className="block w-full text-left" onClick={() => showAppointment(next.id)}>
                <span className="flex items-center justify-between gap-3">
                  <span className="eyebrow text-brand">Próximo · {untilLabel(next.date, now)}</span>
                  <ChevronRight size={20} className="text-muted shrink-0" aria-hidden />
                </span>
                <span className="flex items-baseline gap-2.5 mt-1.5">
                  <span className="font-display text-[34px] font-semibold num leading-none">{formatTime(next.date)}</span>
                  {next.duration ? (
                    <span className="text-[15px] text-muted num">até {endTime(next)}</span>
                  ) : null}
                </span>
                <span className="block text-[19px] font-semibold leading-snug break-words mt-2">{next.clientLabel}</span>
                <span className="block text-[15px] text-muted break-words">{next.serviceLabel}</span>
                <span className="block text-[15px] text-muted">
                  {formatCurrency(next.value)}
                  {next.deposit > 0 && ` · falta ${formatCurrency(remaining(next))}`}
                  {next.status === 'SCHEDULED' && ' · sem confirmar'}
                </span>
              </button>
              {next.client?.allergies && (
                <p className="mt-3 rounded-2xl bg-goldbg text-goldink px-3 py-2 text-[15px] font-semibold">Alergia: {next.client.allergies}</p>
              )}
              <div className="grid grid-cols-2 gap-2 mt-4">
                <MessageButton
                  className="px-3"
                  client={next.client}
                  message={next.client ? appointmentMessage(ref.settings.reminderTemplate, { firstName: next.client.firstName, serviceName: next.serviceLabel, date: next.date, now }) : undefined}
                />
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!!busy}
                  onClick={() => setStatus(next, 'COMPLETED', 'Feito! A receita entrou no Caixa')}
                >
                  <Check size={20} /> Feito
                </button>
              </div>
            </section>
          )}
          {next && <PendingNotice {...pending} className="mt-3" />}

          {day.later.length > 0 && (
            <>
              <SectionTitle>Depois</SectionTitle>
              <List items={day.later} now={now} onOpen={showAppointment} />
            </>
          )}

          {day.earlier.length > 0 && (
            <>
              <SectionTitle>{next ? 'Mais cedo' : 'Hoje'}</SectionTitle>
              <List items={day.earlier} now={now} onOpen={showAppointment} />
            </>
          )}

          {day.close.total > 0 && (
            <Link
              href="/close-day"
              className={`card mt-4 p-4 flex items-center gap-3 ${day.allStarted && day.close.marked < day.close.total ? 'ring-2 ring-brand/40' : ''}`}
            >
              <span className="w-11 h-11 rounded-2xl bg-soft text-brand flex items-center justify-center shrink-0">
                <ClipboardCheck size={22} />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-semibold">Fechar o dia</span>
                <span className="block text-[15px] text-muted">
                  {day.close.marked === day.close.total
                    ? `Tudo marcado · ${formatCurrency(day.close.received)} recebidos`
                    : `${day.close.marked} de ${day.close.total} marcados`}
                </span>
              </span>
              <ChevronRight size={20} className="text-muted" />
            </Link>
          )}
        </>
      )}

      {next && <StarterNotice />}

      {birthdays.length > 0 && (
        <>
          <SectionTitle>Aniversário hoje</SectionTitle>
          <div className="card divide-y divide-line">
            {birthdays.map(c => (
              <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                <Cake size={22} className="text-brand shrink-0" />
                <Link href={`/cliente?id=${c.id}`} className="flex-1 min-w-0 min-h-12 flex items-center">
                  <span className="font-semibold line-clamp-2 break-words">{fullName(c)}</span>
                </Link>
                <MessageButton client={c} message={fillTemplate(ref.settings.birthdayTemplate, { nome: c.firstName })} label="Parabéns" />
              </div>
            ))}
          </div>
        </>
      )}

      {open && <RemindTomorrow open={open} now={now} />}

      <SectionTitle action={<Link href="/schedule" className="text-brand font-semibold min-h-12 inline-flex items-center">Agenda</Link>}>
        Próximos dias
      </SectionTitle>
      {openQuery.loading ? (
        <ListSkeleton rows={2} />
      ) : upcoming.length === 0 ? (
        <p className="card p-5 text-muted text-[15px]">Nenhum atendimento marcado para os próximos dias.</p>
      ) : (
        <List items={upcoming} now={now} onOpen={showAppointment} showDay />
      )}

      <div className="mt-6">
        <LowStockNotice />
        {!ref.support && <BackupReminder />}
      </div>
    </>
  )
}
