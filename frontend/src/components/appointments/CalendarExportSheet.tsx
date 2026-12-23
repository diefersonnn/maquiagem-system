'use client'

import { useMemo, useState } from 'react'
import { addDays, endOfDay, isSameDay } from 'date-fns'
import { CalendarPlus, Check } from 'lucide-react'
import type { AppointmentView } from '@/types'
import Sheet from '@/components/ui/Sheet'
import { EmptyState, ErrorState, Loading, Segmented } from '@/components/ui/bits'
import { useAppointmentsBetween } from '@/lib/live'
import { useAppointmentViews, useRefData } from '@/lib/refdata'
import { downloadText } from '@/lib/backup'
import { cn, formatCurrency, formatTime } from '@/lib/utils'
import { calendarIcs, type CalendarEvent } from '@/lib/domain/calendar'
import { longDay, toDateInput } from '@/lib/domain/dates'
import { isOpen } from '@/lib/domain/status'
import { capitalize, plural } from '@/lib/domain/text'

/** O atendimento como evento da agenda do celular, com lembrete 1 h antes. */
export function appointmentEvent(apt: AppointmentView, intervalMinutes: number): CalendarEvent {
  return {
    id: apt.id,
    start: apt.date,
    minutes: apt.duration || intervalMinutes || 60,
    title: `${apt.clientLabel} · ${apt.serviceLabel}`,
    description: [formatCurrency(apt.value), apt.notes].filter(Boolean).join('\n'),
    alarmMinutes: 60,
  }
}

type Period = 'semana' | '30dias'

/**
 * Escolhe os atendimentos e baixa um arquivo só com todos, para pôr na agenda do celular de uma vez.
 * Só entram os que ainda vão acontecer (agendados ou confirmados). Começam todos marcados.
 */
export default function CalendarExportSheet({
  weekStart, weekEnd, now, onClose,
}: {
  weekStart: Date
  weekEnd: Date
  now: Date
  onClose: () => void
}) {
  const ref = useRefData()
  const [period, setPeriod] = useState<Period>('semana')
  const [unchecked, setUnchecked] = useState<Set<string>>(() => new Set())

  // Fixo enquanto a folha está aberta, para a busca não recomeçar a cada minuto
  const [opened] = useState(now)
  const start = period === 'semana' ? weekStart : opened
  const end = period === 'semana' ? weekEnd : endOfDay(addDays(opened, 30))
  const query = useAppointmentsBetween(start, end)
  const views = useAppointmentViews(query.data)

  const list = useMemo(
    () => (views ?? [])
      .filter(a => isOpen(a.status) && a.date.getTime() >= opened.getTime())
      .sort((a, b) => a.date.getTime() - b.date.getTime()),
    [views, opened],
  )
  const chosen = list.filter(a => !unchecked.has(a.id))
  const allChecked = chosen.length === list.length

  const days = useMemo(() => {
    const groups: { day: Date; apts: AppointmentView[] }[] = []
    for (const apt of list) {
      const last = groups[groups.length - 1]
      if (last && isSameDay(last.day, apt.date)) last.apts.push(apt)
      else groups.push({ day: apt.date, apts: [apt] })
    }
    return groups
  }, [list])

  const toggle = (id: string) => setUnchecked(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  const toggleAll = () => setUnchecked(allChecked ? new Set(list.map(a => a.id)) : new Set())

  const download = () => {
    const events = chosen.map(a => appointmentEvent(a, ref.settings.intervalMinutes))
    downloadText(`atendimentos-${toDateInput(opened)}.ics`, calendarIcs(events, new Date()), 'text/calendar;charset=utf-8')
    onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Pôr na agenda do celular"
      subtitle="Marque os atendimentos e baixe um arquivo só. Ao abrir, o celular adiciona todos de uma vez."
      footer={(
        <button type="button" className="btn-primary w-full" disabled={chosen.length === 0} onClick={download}>
          <CalendarPlus size={20} />
          {chosen.length === 0 ? 'Marque pelo menos um' : `Pôr ${plural(chosen.length, 'atendimento', 'atendimentos')}`}
        </button>
      )}
    >
      <Segmented<Period>
        label="Quais atendimentos"
        value={period}
        onChange={setPeriod}
        options={[{ value: 'semana', label: 'Esta semana' }, { value: '30dias', label: 'Próximos 30 dias' }]}
        className="mb-4"
      />

      {query.error ? (
        <ErrorState />
      ) : views === undefined ? (
        <Loading className="py-10" />
      ) : list.length === 0 ? (
        <EmptyState icon={CalendarPlus} title="Nada para pôr" text="Nenhum atendimento marcado daqui para frente neste período." />
      ) : (
        <>
          <div className="flex items-center justify-between gap-3 mb-2">
            <p className="text-[15px] text-muted">{chosen.length} de {list.length} marcados</p>
            <button type="button" className="btn-ghost text-brand min-h-12 px-3" onClick={toggleAll}>
              {allChecked ? 'Desmarcar todos' : 'Marcar todos'}
            </button>
          </div>
          <div className="grid gap-4">
            {days.map(group => (
              <section key={group.day.getTime()}>
                <h3 className="text-[14px] font-semibold text-muted mb-1.5">{capitalize(longDay(group.day))}</h3>
                <ul className="card overflow-hidden divide-y divide-line">
                  {group.apts.map(apt => {
                    const checked = !unchecked.has(apt.id)
                    return (
                      <li key={apt.id}>
                        <label className="flex items-center gap-3 min-h-[60px] px-4 py-2.5 cursor-pointer hover:bg-ink/[.03]">
                          <input type="checkbox" className="sr-only peer" checked={checked} onChange={() => toggle(apt.id)} />
                          <span
                            aria-hidden
                            className={cn(
                              'grid place-items-center h-6 w-6 shrink-0 rounded-md border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-brand/50',
                              checked ? 'bg-brand border-brand text-onbrand' : 'border-line',
                            )}
                          >
                            {checked && <Check size={16} strokeWidth={3} />}
                          </span>
                          <span className="w-[52px] shrink-0 font-display text-[18px] font-semibold num">{formatTime(apt.date)}</span>
                          <span className="flex-1 min-w-0">
                            <span className="block font-semibold truncate">{apt.clientLabel}</span>
                            <span className="block text-[14px] text-muted truncate">{apt.serviceLabel}</span>
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </Sheet>
  )
}
