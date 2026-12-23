/** Agenda da semana em grade, no computador: que horas mostrar, quem fica ao lado de quem e onde dá para agendar. Funções puras. */
import type { AppointmentStatus } from '@/types'
import { occupiedMinutes } from './slots'
import { isActive } from './status'
import { blocksOnDay, type Block, type TimeRange, type WorkingHours } from './workingHours'

const DAY = 24 * 60
/** Altura mínima de um item ou horário livre, em minutos (1 min = 1 px): menos que isso não dá para clicar. */
export const MIN_MINUTES = 24
const STEP = 30

export interface GridAppointment {
  id: string
  date: Date
  status: AppointmentStatus
  duration?: number | null
}

/** Item da grade: de quando a quando, em minutos desde a meia-noite, e a posição na largura do dia, em %. */
export interface GridItem<A extends GridAppointment = GridAppointment> {
  key: string
  start: number
  end: number
  apt?: A
  block?: Block
  left: number
  width: number
}

export interface GridDay<A extends GridAppointment = GridAppointment> {
  day: Date
  hours: TimeRange | null
  items: GridItem<A>[]
  /** Bloqueio do dia inteiro: aparece no topo da coluna, para não dividir espaço com os atendimentos */
  allDay: Block[]
  free: TimeRange[]
}

function minuteOf(date: Date, day: Date): number {
  if (date.getTime() < day.getTime()) return 0
  const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
  return date.getTime() >= next.getTime() ? DAY : date.getHours() * 60 + date.getMinutes()
}

type Placed<T> = T & { lane: number; lanes: number; group: number }

/**
 * Quem está no mesmo horário fica lado a lado; quem só encosta no fim do outro usa a largura toda.
 * `lane` é a coluna entre os `lanes` do grupo, que são os itens ligados por algum horário em comum.
 */
export function placeLanes<T extends TimeRange>(items: T[]): Placed<T>[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end)
  const out: Placed<T>[] = []
  let group: Placed<T>[] = []
  let groups = 0
  let laneEnds: number[] = []
  const close = () => {
    for (const item of group) item.lanes = laneEnds.length
    out.push(...group)
    group = []
    groups++
    laneEnds = []
  }
  for (const item of sorted) {
    if (group.length && laneEnds.every(end => end <= item.start)) close()
    const free = laneEnds.findIndex(end => end <= item.start)
    const lane = free === -1 ? laneEnds.length : free
    laneEnds[lane] = item.end
    group.push({ ...item, lane, lanes: 1, group: groups })
  }
  close()
  return out
}

/** Largura da tira de cancelado ou falta: sozinha, deixa ver o horário livre ao lado; junto de alguém, fica na beirada. */
const STRIP_ALONE = 72
const STRIP_BESIDE = 22

/** Posição na largura do dia: quem ocupa o horário tem a largura, e a tira de cancelado ou falta fica com a sobra. */
export function placeDay<T extends TimeRange>(taking: T[], strips: T[]): (T & { left: number; width: number })[] {
  const main = placeLanes(taking)
  const side = placeLanes(strips)
  const touches = (a: TimeRange, b: TimeRange) => a.start < b.end && b.start < a.end
  const squeezed = new Set(main.filter(m => side.some(s => touches(m, s))).map(m => m.group))
  const beside = new Set(side.filter(s => main.some(m => touches(m, s))).map(s => s.group))
  const place = (item: Placed<T>, from: number, room: number) =>
    ({ ...item, left: from + (item.lane * room) / item.lanes, width: room / item.lanes })
  return [
    ...main.map(m => place(m, 0, squeezed.has(m.group) ? 100 - STRIP_BESIDE : 100)),
    ...side.map(s => beside.has(s.group) ? place(s, 100 - STRIP_BESIDE, STRIP_BESIDE) : place(s, 0, STRIP_ALONE)),
  ].sort((a, b) => a.start - b.start)
}

/** Horários livres para clicar, de meia em meia hora. O primeiro começa quando o atendimento anterior termina. */
export function freeRanges(range: TimeRange, busy: TimeRange[]): TimeRange[] {
  const out: TimeRange[] = []
  const fill = (from: number, to: number) => {
    if (to - from < MIN_MINUTES) return
    let start = from
    while (start < to) {
      let end = Math.floor(start / STEP) * STEP + STEP
      if (end - start < MIN_MINUTES) end += STEP
      if (to - end < MIN_MINUTES) end = to
      out.push({ start, end })
      start = end
    }
  }
  let at = range.start
  for (const b of [...busy].sort((a, c) => a.start - c.start)) {
    fill(at, Math.min(b.start, range.end))
    at = Math.max(at, b.end)
  }
  fill(at, range.end)
  return out
}

/** A semana pronta para desenhar: as horas à vista, iguais nos sete dias, e o que há em cada dia. */
export function weekGrid<A extends GridAppointment>(
  days: Date[], apts: A[], blocks: Block[], hours: WorkingHours, intervalMinutes: number,
): { range: TimeRange; days: GridDay<A>[] } {
  const perDay = days.map(date => {
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)
    const dayApts = apts.filter(a => a.date.getTime() >= day.getTime() && a.date.getTime() < next.getTime())
    const dayBlocks = blocksOnDay(blocks, day).map(block => ({ block, start: minuteOf(block.start, day), end: minuteOf(block.end, day) }))
    return {
      day,
      hours: hours.days[day.getDay()] ?? null,
      apts: dayApts.map(apt => {
        const start = minuteOf(apt.date, day)
        // Cancelado e falta não ocupam o horário: viram uma tira, e o resto fica livre para agendar
        const minutes = isActive(apt.status) ? Math.max(MIN_MINUTES, occupiedMinutes(apt.duration, intervalMinutes)) : MIN_MINUTES
        return { key: apt.id, apt, start: Math.min(start, DAY - MIN_MINUTES), end: Math.min(DAY, start + minutes) }
      }),
      allDay: dayBlocks.filter(b => b.start === 0 && b.end === DAY).map(b => b.block),
      parts: dayBlocks.filter(b => b.end > b.start && !(b.start === 0 && b.end === DAY)),
    }
  })

  // Vão à vista o expediente da semana e os atendimentos fora dele
  const seen = perDay.flatMap(d => [...(d.hours ? [d.hours] : []), ...d.apts])
  const range = {
    start: seen.length ? Math.min(...seen.map(s => s.start)) : 8 * 60,
    end: seen.length ? Math.max(...seen.map(s => s.end)) : 18 * 60,
  }
  // Um bloqueio só estica a grade quando está inteiro fora dela: "18:00 às 24:00" não traz a noite toda junto
  for (const b of perDay.flatMap(d => d.parts)) {
    if (b.end <= range.start) range.start = b.start
    else if (b.start >= range.end) range.end = b.end
  }
  range.start = Math.floor(range.start / 60) * 60
  range.end = Math.ceil(range.end / 60) * 60

  return {
    range,
    days: perDay.map(d => {
      const parts = d.parts.map(b => {
        const start = Math.max(b.start, range.start)
        return { key: `bloqueio-${b.block.id}`, block: b.block, start, end: Math.min(range.end, Math.max(b.end, start + MIN_MINUTES)) }
      })
      const taking: Omit<GridItem<A>, 'left' | 'width'>[] = [...d.apts.filter(a => isActive(a.apt.status)), ...parts]
      const strips = d.apts.filter(a => !isActive(a.apt.status))
      return { day: d.day, hours: d.hours, allDay: d.allDay, items: placeDay(taking, strips), free: freeRanges(range, taking) }
    }),
  }
}
