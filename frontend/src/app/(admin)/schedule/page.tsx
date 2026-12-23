'use client'

import { Suspense, useCallback, useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, getDay, isSameDay,
  startOfDay, startOfMonth, startOfWeek,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Ban, CalendarCheck, CalendarPlus, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import type { AppointmentView } from '@/types'
import { useToast } from '@/app/providers'
import PageHeader from '@/components/layout/PageHeader'
import { EmptyState, ErrorState, Loading, Segmented } from '@/components/ui/bits'
import AppointmentRow from '@/components/appointments/AppointmentRow'
import { useAgendaActions } from '@/components/appointments/AgendaActions'
import BlockSheet from '@/components/appointments/BlockSheet'
import WeekGrid from '@/components/appointments/WeekGrid'
import { GOOGLE_CHANGED, useGoogleConnected } from '@/components/layout/GoogleSync'
import { forgetSent } from '@/lib/googleCalendar'
import { useAppointmentsBetween, useBlocksFrom } from '@/lib/live'
import { deleteBlock } from '@/lib/firestore'
import { useWrite } from '@/lib/useWrite'
import { useAppointmentViews, useRefData } from '@/lib/refdata'
import { useMediaQuery, useNow } from '@/lib/hooks'
import { cn, formatCurrency, formatTime } from '@/lib/utils'
import { atNoon, longDay, monthLabel, parseDateInput, toDateInput } from '@/lib/domain/dates'
import { expectedTotal } from '@/lib/domain/finance'
import { dayGaps, heatLevel, loadDots } from '@/lib/domain/slots'
import { isActive } from '@/lib/domain/status'
import { capitalize, plural } from '@/lib/domain/text'
import { blockLabel, blocksOnDay, dayHoursLabel, unavailableAsBusy, type Block } from '@/lib/domain/workingHours'

type View = 'semana' | 'mes'

const WEEK_OPTS = { weekStartsOn: 0 as const }
const NO_BLOCKS: Block[] = []

/**
 * Mapa de calor do mês: uma cor só, do claro (pouco) ao escuro (cheio).
 * Texto conferido nos dois modos: WCAG ≥ 4,9:1 e APCA ≥ 46 em todos os níveis.
 */
const HEAT_STYLE = [
  'bg-ink/[.04] text-ink',
  'bg-brand/15 text-ink',
  'bg-brand/35 text-ink',
  'bg-brand/55 text-ink',
  'bg-brand text-onbrand',
]
const HEAT_LEGEND = ['0', '1-2', '3-5', '6-9', '10+']

function countByDay(apts: AppointmentView[] | undefined) {
  const map = new Map<string, number>()
  for (const a of apts ?? []) {
    if (!isActive(a.status)) continue
    const key = toDateInput(a.date)
    map.set(key, (map.get(key) ?? 0) + 1)
  }
  return map
}

function Arrow({ dir, label, onClick }: { dir: 'prev' | 'next'; label: string; onClick: () => void }) {
  const Icon = dir === 'prev' ? ChevronLeft : ChevronRight
  return (
    <button type="button" className="icon-btn" onClick={onClick} aria-label={label}>
      <Icon size={22} />
    </button>
  )
}

function WeekArrows({ selected, go }: { selected: Date; go: (day: Date) => void }) {
  return (
    <>
      <Arrow dir="prev" label="Semana anterior" onClick={() => go(addWeeks(selected, -1))} />
      <span className="text-[15px] font-semibold text-muted">
        {format(startOfWeek(selected, WEEK_OPTS), 'd MMM', { locale: ptBR })} - {format(endOfWeek(selected, WEEK_OPTS), 'd MMM', { locale: ptBR })}
      </span>
      <Arrow dir="next" label="Próxima semana" onClick={() => go(addWeeks(selected, 1))} />
    </>
  )
}

/** `wide`: no computador, os sete dias em grade no lugar da lista de um dia. A leitura do banco é a mesma. */
function WeekView({ selected, now, go, wide }: { selected: Date; now: Date; go: (day: Date, view?: View) => void; wide: boolean }) {
  const ref = useRefData()
  const { showAppointment, newAppointment } = useAgendaActions()
  const weekStart = startOfWeek(selected, WEEK_OPTS)
  const weekEnd = endOfWeek(selected, WEEK_OPTS)
  const query = useAppointmentsBetween(weekStart, weekEnd)
  const week = useAppointmentViews(query.data)
  const blocks = useBlocksFrom(weekStart)
  const { busy: removing, run } = useWrite()
  const [blocking, setBlocking] = useState(false)
  const google = useGoogleConnected()
  const { addToast } = useToast()
  // A agenda já vai sozinha; isto manda tudo de novo, para quando ela mexeu nos eventos lá no Google
  const sendToGoogle = () => {
    forgetSent()
    window.dispatchEvent(new Event(GOOGLE_CHANGED))
    addToast('success', 'Enviando os atendimentos ao Google Agenda')
  }
  const counts = useMemo(() => countByDay(week), [week])
  const weekKey = weekStart.getTime()
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(new Date(weekKey), i)), [weekKey])

  const dayList = useMemo(() => (week ?? []).filter(a => isSameDay(a.date, selected)), [week, selected])
  const active = dayList.filter(a => isActive(a.status))
  const expected = expectedTotal(dayList)
  const hours = ref.settings.workingHours
  const dayBlocks = useMemo(() => blocksOnDay(blocks.data ?? [], selected), [blocks.data, selected])

  // Horários livres entre atendimentos (o almoço e os bloqueios não contam como livres), só daqui para frente
  const rows = useMemo(() => {
    const taken = [...dayList, ...unavailableAsBusy(selected, hours, dayBlocks)]
    const gaps = dayGaps(taken, ref.settings.intervalMinutes).filter(g => g.start.getTime() >= now.getTime())
    type Row =
      | { kind: 'apt'; at: number; apt: AppointmentView }
      | { kind: 'gap'; at: number; start: Date; minutes: number }
      | { kind: 'block'; at: number; block: Block }
    const items: Row[] = [
      ...dayList.map(apt => ({ kind: 'apt' as const, at: apt.date.getTime(), apt })),
      ...gaps.map(g => ({ kind: 'gap' as const, at: g.start.getTime(), start: g.start, minutes: g.minutes })),
      ...dayBlocks.map(block => ({ kind: 'block' as const, at: Math.max(block.start.getTime(), selected.getTime()), block })),
    ]
    return items.sort((a, b) => a.at - b.at)
  }, [dayList, dayBlocks, hours, selected, ref.settings.intervalMinutes, now])

  const summary = (
    <>
      {plural(active.length, 'atendimento', 'atendimentos')}{expected > 0 && ` · ${formatCurrency(expected)}`}
      {' · '}{hours.days[selected.getDay()] ? `Atende ${dayHoursLabel(hours, selected.getDay())}` : 'Folga'}
    </>
  )
  const unblock = (id: string) => run(`unblock-${id}`, () => deleteBlock(id), 'Horário liberado')

  if (wide) {
    if (query.error) return <ErrorState />
    return (
      <>
        <div className="flex items-center gap-2 mb-2">
          <div className="flex-1 min-w-0 flex flex-wrap items-baseline gap-x-3">
            <h2 className="font-display text-[20px] font-semibold leading-tight">{capitalize(longDay(selected))}</h2>
            <p className="text-[15px] text-muted">{summary}</p>
          </div>
          {google && <button type="button" className="btn-ghost text-muted px-3" onClick={sendToGoogle}><CalendarCheck size={20} /> Enviar ao Google Agenda</button>}
          <button type="button" className="btn-ghost text-muted px-3" onClick={() => setBlocking(true)}><Ban size={20} /> Bloquear horário</button>
        </div>
        <WeekGrid
          days={days} selected={selected} now={now} week={week} blocks={blocks.data ?? NO_BLOCKS} hours={hours}
          intervalMinutes={ref.settings.intervalMinutes} unblocking={!!removing} onUnblock={unblock}
          onSelectDay={go} onOpen={showAppointment} onNew={date => newAppointment({ date, withTime: true })}
        />
        {blocking && <BlockSheet day={selected} onClose={() => setBlocking(false)} />}
      </>
    )
  }

  return (
    <>
      <div className="flex items-center justify-between -mx-2 mb-1"><WeekArrows selected={selected} go={go} /></div>

      <div className="grid grid-cols-7 gap-1 card p-1.5" role="group" aria-label="Dias da semana">
        {days.map(d => {
          const count = counts.get(toDateInput(d)) ?? 0
          const isSel = isSameDay(d, selected)
          const isToday = isSameDay(d, now)
          return (
            <button
              key={d.getTime()}
              type="button"
              onClick={() => go(d)}
              aria-pressed={isSel}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 min-h-[72px] rounded-2xl transition-colors',
                isSel ? 'bg-brand text-onbrand' : isToday ? 'text-brand bg-soft' : 'hover:bg-ink/5',
              )}
            >
              <span className="sr-only">{longDay(d)}: {plural(count, 'atendimento', 'atendimentos')}</span>
              <span aria-hidden className={cn('text-[13px] font-semibold uppercase', !isSel && 'text-muted', isToday && !isSel && 'text-brand')}>
                {format(d, 'EEEEE', { locale: ptBR })}
              </span>
              <span aria-hidden className="text-[18px] font-bold num leading-tight">{format(d, 'd')}</span>
              <span className="flex gap-0.5 h-1.5" aria-hidden>
                {Array.from({ length: loadDots(count) }, (_, i) => (
                  <span key={i} className={cn('w-1.5 h-1.5 rounded-full', isSel ? 'bg-onbrand' : 'bg-brand')} />
                ))}
              </span>
            </button>
          )
        })}
      </div>

      <div className="flex items-end justify-between gap-3 mt-6 mb-2.5">
        <div>
          <h2 className="font-display text-[22px] font-semibold leading-tight">{capitalize(longDay(selected))}</h2>
          <p className="text-[15px] text-muted">
            {summary}
          </p>
        </div>
        {!isSameDay(selected, now) && (
          <button type="button" className="btn-ghost text-brand px-3" onClick={() => go(now)}>Hoje</button>
        )}
      </div>

      {query.error ? (
        <ErrorState />
      ) : week === undefined ? (
        <Loading className="py-10" />
      ) : dayList.length === 0 && dayBlocks.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={CalendarPlus}
            title="Dia livre"
            text="Nenhum atendimento neste dia."
            action={<button type="button" className="btn-primary" onClick={() => newAppointment({ date: atNoon(selected) })}><Plus size={20} /> Agendar neste dia</button>}
          />
        </div>
      ) : (
        <>
          <div className="card overflow-hidden divide-y divide-line">
            {rows.map(row => row.kind === 'apt' ? (
              <AppointmentRow key={row.apt.id} apt={row.apt} now={now} onOpen={() => showAppointment(row.apt.id)} />
            ) : row.kind === 'block' ? (
              <div key={`block-${row.block.id}`} className="flex items-center gap-3 px-4 py-2 min-h-[60px] bg-ink/[.04]">
                <span className="w-[60px] shrink-0 text-muted" aria-hidden><Ban size={20} /></span>
                <span className="flex-1 min-w-0 text-[15px]">
                  <span className="block font-semibold">Bloqueado · {blockLabel(row.block, selected)}</span>
                  {row.block.reason && <span className="text-muted line-clamp-2 break-words">{row.block.reason}</span>}
                </span>
                <button
                  type="button"
                  className="btn-ghost min-h-12 px-3"
                  disabled={!!removing}
                  aria-label={`Liberar o bloqueio ${blockLabel(row.block, selected)}`}
                  onClick={() => unblock(row.block.id)}
                >
                  Liberar
                </button>
              </div>
            ) : (
              <div key={`gap-${row.at}`} className="flex items-center gap-3 px-4 py-2 min-h-[60px] bg-soft/40">
                <span className="w-[60px] shrink-0 font-display text-[19px] font-semibold num text-muted">{formatTime(row.start)}</span>
                <span className="flex-1 text-[15px] text-muted">Livre · {row.minutes} min</span>
                <button type="button" className="btn-soft min-h-12 px-4" onClick={() => newAppointment({ date: row.start, withTime: true })}>
                  <Plus size={18} /> Encaixar
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="btn-ghost text-brand mt-2 -ml-3" onClick={() => newAppointment({ date: atNoon(selected) })}>
            <Plus size={20} /> Agendar neste dia
          </button>
        </>
      )}
      {week !== undefined && !query.error && (
        <>
          <button type="button" className="btn-ghost text-muted mt-1 -ml-3 flex" onClick={() => setBlocking(true)}>
            <Ban size={20} /> Bloquear horário
          </button>
          {google && (
            <button type="button" className="btn-ghost text-muted mt-1 -ml-3 flex" onClick={sendToGoogle}>
              <CalendarCheck size={20} /> Enviar ao Google Agenda
            </button>
          )}
        </>
      )}
      {blocking && <BlockSheet day={selected} onClose={() => setBlocking(false)} />}
    </>
  )
}

function MonthView({ selected, now, go }: { selected: Date; now: Date; go: (day: Date, view?: View) => void }) {
  const monthStart = startOfMonth(selected)
  const monthEnd = endOfMonth(selected)
  const query = useAppointmentsBetween(monthStart, monthEnd)
  const month = useAppointmentViews(query.data)
  const counts = useMemo(() => countByDay(month), [month])
  const total = month?.filter(a => isActive(a.status)).length ?? 0
  const expected = expectedTotal(month ?? [])

  const lead = getDay(monthStart) // domingo = 0
  const days = Array.from({ length: monthEnd.getDate() }, (_, i) => addDays(monthStart, i))
  const weekdayLetters = Array.from({ length: 7 }, (_, i) => format(addDays(startOfWeek(now, WEEK_OPTS), i), 'EEEEE', { locale: ptBR }))

  if (query.error) return <ErrorState />

  return (
    <>
      <div className="flex items-center justify-between -mx-2 mb-1">
        <Arrow dir="prev" label="Mês anterior" onClick={() => go(addMonths(selected, -1), 'mes')} />
        <span className="text-[15px] font-semibold text-muted">
          {month === undefined ? 'Carregando…' : `${plural(total, 'atendimento', 'atendimentos')} · ${formatCurrency(expected)}`}
        </span>
        <Arrow dir="next" label="Próximo mês" onClick={() => go(addMonths(selected, 1), 'mes')} />
      </div>

      <div className={cn('card p-2 transition-opacity', month === undefined && 'opacity-60')}>
        <div className="grid grid-cols-7 gap-1 mb-1" aria-hidden>
          {weekdayLetters.map((l, i) => <span key={i} className="text-center text-[13px] font-semibold uppercase text-muted py-1">{l}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: lead }, (_, i) => <span key={`lead-${i}`} />)}
          {days.map(d => {
            const count = counts.get(toDateInput(d)) ?? 0
            const level = heatLevel(count)
            const isToday = isSameDay(d, now)
            const label = `${longDay(d)}: ${plural(count, 'atendimento', 'atendimentos')}`
            return (
              <button
                key={d.getTime()}
                type="button"
                onClick={() => go(d, 'semana')}
                aria-label={label}
                title={label}
                className={cn(
                  'h-12 rounded-xl flex items-center justify-center text-[17px] font-bold num transition hover:ring-2 hover:ring-brand/40',
                  HEAT_STYLE[level],
                  isToday && 'ring-2 ring-ink',
                )}
              >
                {format(d, 'd')}
              </button>
            )
          })}
        </div>

        <div className="flex items-center justify-end gap-1.5 mt-3 px-1 text-[13px] text-muted" aria-label="Legenda: atendimentos por dia">
          <span className="mr-1">Atendimentos por dia</span>
          {HEAT_LEGEND.map((l, i) => (
            <span key={l} className="flex flex-col items-center gap-0.5">
              <span className={cn('w-6 h-4 rounded', HEAT_STYLE[i])} aria-hidden />
              <span className="num">{l}</span>
            </span>
          ))}
        </div>
      </div>
      <p className="text-[14px] text-muted mt-3">Toque num dia para ver os atendimentos.</p>
    </>
  )
}

function SchedulePage() {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const now = useNow()
  // A partir de 1024 px, onde aparece a barra lateral (lg)
  const wide = useMediaQuery('(min-width: 1024px)')

  const view: View = params.get('ver') === 'mes' ? 'mes' : 'semana'
  const dayParam = params.get('dia') ?? ''
  const todayKey = toDateInput(now)
  const selected = useMemo(
    () => startOfDay(parseDateInput(dayParam) ?? parseDateInput(todayKey) ?? new Date()),
    [dayParam, todayKey],
  )

  const go = useCallback((day: Date, nextView: View = view) => {
    const qs = new URLSearchParams()
    if (!isSameDay(day, new Date())) qs.set('dia', toDateInput(day))
    if (nextView === 'mes') qs.set('ver', 'mes')
    const s = qs.toString()
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false })
  }, [router, pathname, view])

  const grid = wide && view === 'semana'

  return (
    <>
      <PageHeader
        eyebrow={selected.getFullYear() !== now.getFullYear() ? String(selected.getFullYear()) : undefined}
        title={monthLabel(selected, now).replace(/ de \d{4}$/, '')}
      />
      <div className={cn('mb-4', grid && 'flex items-center gap-1 -mt-2 mb-2')}>
        <Segmented<View>
          label="Visualização da agenda"
          value={view}
          onChange={v => go(selected, v)}
          options={[{ value: 'semana', label: 'Semana' }, { value: 'mes', label: 'Mês' }]}
          className={grid ? 'w-72 mr-3' : undefined}
        />
        {grid && <WeekArrows selected={selected} go={go} />}
        {grid && !isSameDay(selected, now) && <button type="button" className="btn-ghost text-brand px-3" onClick={() => go(now)}>Hoje</button>}
      </div>
      {view === 'semana'
        ? <WeekView selected={selected} now={now} go={go} wide={wide} />
        : <MonthView selected={selected} now={now} go={go} />}
    </>
  )
}

export default function SchedulePageWrapper() {
  return (
    <Suspense fallback={<Loading />}>
      <SchedulePage />
    </Suspense>
  )
}
