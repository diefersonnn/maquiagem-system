'use client'

import { useMemo, useRef, useState } from 'react'
import { isSameDay } from 'date-fns'
import { AlertCircle, Ban, Check, CheckCheck, Clock, Plus, X, type LucideIcon } from 'lucide-react'
import type { AppointmentView } from '@/types'
import { cn, formatCurrency, formatTime } from '@/lib/utils'
import { longDay } from '@/lib/domain/dates'
import { isActive, isOpen, STATUS_LABEL } from '@/lib/domain/status'
import { capitalize, plural } from '@/lib/domain/text'
import { weekGrid, type GridDay, type GridItem } from '@/lib/domain/weekGrid'
import { blockLabel, dayHoursLabel, formatClock, WEEKDAY_NAMES, type Block, type TimeRange, type WorkingHours } from '@/lib/domain/workingHours'
import { STATUS_STYLE } from './StatusTag'

/** 1 minuto = 1 px */
const LINE = 16
const px = (from: number, to: number) => to - from

type Look = { label: string; icon: LucideIcon; style: string }

const SCHEDULED: Look = { label: STATUS_LABEL.SCHEDULED, icon: Clock, style: 'bg-card text-ink border border-dashed border-muted' }
const NO_OUTCOME: Look = { label: 'Sem desfecho', icon: AlertCircle, style: 'bg-goldbg text-goldink border border-dashed border-goldink' }
const LOOKS: Record<AppointmentView['status'], Look> = {
  SCHEDULED,
  CONFIRMED: { label: STATUS_LABEL.CONFIRMED, icon: Check, style: STATUS_STYLE.CONFIRMED },
  COMPLETED: { label: STATUS_LABEL.COMPLETED, icon: CheckCheck, style: STATUS_STYLE.COMPLETED },
  NO_SHOW: { label: STATUS_LABEL.NO_SHOW, icon: X, style: STATUS_STYLE.NO_SHOW },
  CANCELLED: { label: STATUS_LABEL.CANCELLED, icon: Ban, style: 'bg-bg text-muted border border-line' },
}
const LEGEND = [SCHEDULED, LOOKS.CONFIRMED, LOOKS.COMPLETED, NO_OUTCOME, LOOKS.NO_SHOW, LOOKS.CANCELLED]

function lookOf(apt: AppointmentView, now: Date): Look {
  return isOpen(apt.status) && apt.date.getTime() < now.getTime() ? NO_OUTCOME : LOOKS[apt.status]
}

function AppointmentBox({ item, apt, now, onOpen }: { item: GridItem<AppointmentView>; apt: AppointmentView; now: Date; onOpen: () => void }) {
  const look = lookOf(apt, now)
  const height = px(item.start, item.end) - 2
  // Linhas de texto que cabem inteiras: nome, situação e hora, serviço
  const lines = Math.floor((height - 6) / LINE)
  // Três ou mais ao mesmo tempo: uma linha para cada coisa, porque quebrar no meio da palavra não ajuda a ler
  const narrow = item.width < 45
  const nameLines = lines >= 4 && !narrow ? 2 : 1
  const showService = lines > nameLines + 1
  const status = `${look.label} · ${formatTime(apt.date)}`
  const until = apt.duration ? `, até ${formatTime(new Date(apt.date.getTime() + apt.duration * 60_000))}` : ''
  const end = `${until}, ${formatCurrency(apt.value)}`
  // O que não coube escrito vai para o leitor de tela e para a dica do mouse
  const unseen = (text: string) => <span className="sr-only">, {text}</span>

  return (
    <button
      type="button"
      onClick={onOpen}
      title={`${apt.clientLabel}, ${status}, ${apt.serviceLabel}${end}`}
      className={cn(
        'w-full h-full rounded-lg px-1.5 text-left text-[13px] leading-4 overflow-hidden transition hover:brightness-95 dark:hover:brightness-125 focus-visible:relative focus-visible:z-20',
        look.style,
        lines >= 2 ? 'flex flex-col py-[3px]' : 'flex items-center gap-1',
      )}
    >
      {lines >= 2 ? (
        <>
          <span className={cn('font-semibold break-words', nameLines === 2 ? 'line-clamp-2' : 'line-clamp-1 break-all')}>{apt.clientLabel}</span>
          <span className="truncate shrink-0 text-[12px] num">{status}</span>
          {showService ? (
            <span className={cn('text-[12px] overflow-hidden', narrow ? 'break-all' : 'break-words')} style={{ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: narrow ? 1 : lines - nameLines - 1 }}>
              {apt.serviceLabel}
            </span>
          ) : unseen(apt.serviceLabel)}
          <span className="sr-only">{end}</span>
        </>
      ) : (
        <>
          <look.icon size={14} className="shrink-0" aria-hidden />
          <span className={cn('font-semibold truncate', apt.status === 'CANCELLED' && 'line-through')}>{apt.clientLabel}</span>
          {unseen(`${status}, ${apt.serviceLabel}${end}`)}
        </>
      )}
    </button>
  )
}

function BlockBox({ block, day, height, busy, onRemove }: { block: Block; day: Date; height: number; busy: boolean; onRemove: () => void }) {
  const label = blockLabel(block, day)
  return (
    <div
      className="w-full h-full rounded-lg px-1.5 py-0.5 overflow-hidden bg-line text-ink text-[12px] leading-4"
      title={`Bloqueado, ${label}${block.reason ? `, ${block.reason}` : ''}`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="font-semibold truncate">Bloqueado</span>
        <button
          type="button"
          className="shrink-0 min-h-[22px] px-1 -mr-1 rounded font-semibold underline underline-offset-2 hover:bg-ink/10"
          disabled={busy}
          aria-label={`Liberar o bloqueio ${label} de ${longDay(day)}`}
          onClick={onRemove}
        >
          Liberar
        </button>
      </div>
      {height >= 44 && <p className={height >= 60 ? 'line-clamp-2 break-words' : 'truncate'}>{block.reason ?? label}</p>}
    </div>
  )
}

interface WeekGridProps {
  days: Date[]
  selected: Date
  now: Date
  /** undefined enquanto a semana carrega */
  week: AppointmentView[] | undefined
  blocks: Block[]
  hours: WorkingHours
  intervalMinutes: number
  onSelectDay: (day: Date) => void
  onOpen: (id: string) => void
  onNew: (date: Date) => void
  onUnblock: (id: string) => void
  unblocking: boolean
}

/** A semana no computador: sete dias por horário. Clicar num atendimento abre o detalhe; num horário vazio, agenda ali. */
export default function WeekGrid({
  days, selected, now, week, blocks, hours, intervalMinutes, onSelectDay, onOpen, onNew, onUnblock, unblocking,
}: WeekGridProps) {
  const grid = useMemo(() => weekGrid(days, week ?? [], blocks, hours, intervalMinutes), [days, week, blocks, hours, intervalMinutes])
  const { start, end } = grid.range
  const body = useRef<HTMLDivElement>(null)

  // Um Tab só para os horários livres: depois, as setas andam entre eles
  const [focused, setFocused] = useState<string | null>(null)
  const slotKey = (d: number, s: TimeRange) => `${d}-${s.start}`
  const firstSlot = () => {
    const d = Math.max(0, grid.days.findIndex(g => isSameDay(g.day, selected)))
    const minute = isSameDay(selected, now) ? now.getHours() * 60 + now.getMinutes() : grid.days[d].hours?.start ?? start
    const slot = grid.days[d].free.find(s => s.start >= minute) ?? grid.days[d].free[0]
    if (slot) return slotKey(d, slot)
    const other = grid.days.findIndex(g => g.free.length > 0)
    return other === -1 ? '' : slotKey(other, grid.days[other].free[0])
  }
  const exists = focused !== null && grid.days.some((g, d) => g.free.some(s => slotKey(d, s) === focused))
  const tabStop = exists ? focused : firstSlot()

  const move = (e: React.KeyboardEvent, d: number, slot: TimeRange) => {
    const list = grid.days[d].free
    const i = list.indexOf(slot)
    let to: string | null = null
    if (e.key === 'ArrowDown' && list[i + 1]) to = slotKey(d, list[i + 1])
    else if (e.key === 'ArrowUp' && list[i - 1]) to = slotKey(d, list[i - 1])
    else if (e.key === 'Home') to = slotKey(d, list[0])
    else if (e.key === 'End') to = slotKey(d, list[list.length - 1])
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const step = e.key === 'ArrowLeft' ? -1 : 1
      for (let n = d + step; n >= 0 && n < 7 && !to; n += step) {
        const near = [...grid.days[n].free].sort((a, b) => Math.abs(a.start - slot.start) - Math.abs(b.start - slot.start))[0]
        if (near) to = slotKey(n, near)
      }
    } else return
    e.preventDefault()
    if (!to) return
    setFocused(to)
    body.current?.querySelector<HTMLElement>(`[data-slot="${to}"]`)?.focus()
  }

  const timeAt = (day: Date, minutes: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes)
  const hourLines = Array.from({ length: (end - start) / 60 }, (_, i) => start + i * 60)
  const nowMinute = now.getHours() * 60 + now.getMinutes()
  const columns = 'grid grid-cols-[52px_repeat(7,minmax(0,1fr))]'

  /** Fora do expediente, almoço e folga: mais escuro, mas ainda dá para agendar */
  const closed = (g: GridDay): TimeRange[] => {
    if (!g.hours || g.allDay.length) return [{ start, end }]
    return [{ start, end: g.hours.start }, { start: g.hours.end, end }, ...(hours.lunch ? [hours.lunch] : [])]
      .map(r => ({ start: Math.max(start, r.start), end: Math.min(end, r.end) })).filter(r => r.end > r.start)
  }

  return (
    <div data-wide>
      <div className="card">
        <div className={cn(columns, 'sticky top-0 z-20 bg-card rounded-t-card border-b border-line py-1.5')} role="group" aria-label="Dias da semana">
          <span className="flex items-center justify-center">
            {week === undefined && (
              <span role="status" className="w-5 h-5 rounded-full border-2 border-brand border-t-transparent animate-spin"><span className="sr-only">Carregando…</span></span>
            )}
          </span>
          {grid.days.map(g => {
            const count = g.items.filter(i => i.apt && isActive(i.apt.status)).length
            const isSel = isSameDay(g.day, selected)
            const isToday = isSameDay(g.day, now)
            return (
              <div key={g.day.getTime()} className="px-1 min-w-0">
                <button
                  type="button"
                  aria-pressed={isSel}
                  onClick={() => onSelectDay(g.day)}
                  className={cn(
                    'flex flex-col items-center justify-center w-full min-h-[52px] rounded-2xl leading-tight transition-colors',
                    isSel ? 'bg-brand text-onbrand' : isToday ? 'text-brand bg-soft' : 'hover:bg-ink/5',
                  )}
                >
                  <span className="sr-only">{longDay(g.day)}: {plural(count, 'atendimento', 'atendimentos')}, {g.hours ? `atende ${dayHoursLabel(hours, g.day.getDay())}` : 'folga'}</span>
                  <span aria-hidden className={cn('text-[13px]', !isSel && !isToday && 'text-muted')}>{WEEKDAY_NAMES[g.day.getDay()].slice(0, 3)}{!g.hours && ' · Folga'}</span>
                  <span aria-hidden className="text-[18px] font-bold num">{g.day.getDate()}</span>
                </button>
                {g.allDay.map(b => (
                  <div key={b.id} className="mt-1 h-11">
                    <BlockBox block={b} day={g.day} height={44} busy={unblocking} onRemove={() => onUnblock(b.id)} />
                  </div>
                ))}
              </div>
            )
          })}
        </div>

        <div ref={body} className={cn(columns, 'relative')} style={{ height: px(start, end) }}>
          {hourLines.map((minute, i) => (
            <div key={minute} aria-hidden className={cn('absolute inset-x-0 pointer-events-none', i > 0 && 'border-t border-line')} style={{ top: px(start, minute) }}>
              <span className="block w-[52px] pt-0.5 text-center text-[13px] text-muted num">{formatClock(minute)}</span>
            </div>
          ))}
          <span />
          {grid.days.map((g, d) => (
            <div
              key={g.day.getTime()}
              role="group"
              aria-label={capitalize(longDay(g.day))}
              className={cn('relative min-w-0 border-l border-line', isSameDay(g.day, selected) && 'bg-brand/[.04]')}
            >
              {closed(g).map(r => <div key={r.start} aria-hidden className="absolute inset-x-0 bg-ink/[.045]" style={{ top: px(start, r.start), height: px(r.start, r.end) }} />)}
              {week !== undefined && g.free.map(s => {
                const key = slotKey(d, s)
                return (
                  <button
                    key={key}
                    type="button"
                    data-slot={key}
                    tabIndex={key === tabStop ? 0 : -1}
                    onFocus={() => setFocused(key)}
                    onKeyDown={e => move(e, d, s)}
                    onClick={() => onNew(timeAt(g.day, s.start))}
                    aria-label={`Agendar ${longDay(g.day)} às ${formatClock(s.start)}`}
                    className="group absolute inset-x-0.5 scroll-mt-32 scroll-mb-4 rounded-lg text-left text-[13px] font-semibold text-brand hover:bg-soft focus-visible:bg-soft focus-visible:-outline-offset-2"
                    style={{ top: px(start, s.start) + 1, height: px(s.start, s.end) - 2 }}
                  >
                    <span aria-hidden className="flex items-center gap-1 h-6 px-1.5 num opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">
                      <Plus size={14} /> {formatClock(s.start)}
                    </span>
                  </button>
                )
              })}
              {g.items.map(item => (
                <div
                  key={item.key}
                  className="absolute z-10 px-0.5"
                  style={{ top: px(start, item.start) + 1, height: px(item.start, item.end) - 2, left: `${item.left}%`, width: `${item.width}%` }}
                >
                  {item.apt
                    ? <AppointmentBox item={item} apt={item.apt} now={now} onOpen={() => onOpen(item.key)} />
                    : item.block && <BlockBox block={item.block} day={g.day} height={px(item.start, item.end)} busy={unblocking} onRemove={() => onUnblock((item.block as Block).id)} />}
                </div>
              ))}
              {isSameDay(g.day, now) && nowMinute >= start && nowMinute < end && (
                <div aria-hidden className="absolute inset-x-0 z-10 h-0.5 bg-brand pointer-events-none" style={{ top: px(start, nowMinute) }}>
                  <span className="absolute -left-1 -top-[3px] w-2 h-2 rounded-full bg-brand" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-2 mt-3 text-[13px] text-muted" aria-label="Situações">
        {LEGEND.map(l => (
          <li key={l.label} className="flex items-center gap-1.5">
            <span className={cn('inline-flex items-center justify-center w-6 h-5 rounded', l.style, 'no-underline')} aria-hidden><l.icon size={13} /></span>
            {l.label}
          </li>
        ))}
      </ul>
    </div>
  )
}
