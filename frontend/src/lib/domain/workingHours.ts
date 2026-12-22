/**
 * Horário de trabalho, almoço e bloqueios da agenda. Funções puras.
 *
 * O horário fica em Ajustes (settings/working_hours) como texto JSON. Os bloqueios (folga num
 * dia, consulta médica, curso) ficam na coleção blocks, com início, fim e motivo.
 * Nada disso impede agendar: o app só deixa de sugerir esses horários e avisa antes.
 */
import { freeSlots, type Busy } from './slots'

/** Faixa de um dia, em minutos desde a meia-noite: 08:30 → 510. */
export interface TimeRange {
  start: number
  end: number
}

export interface WorkingHours {
  /** Um item por dia da semana, de domingo (0) a sábado (6). null = folga */
  days: (TimeRange | null)[]
  /** Almoço ou intervalo fixo, igual em todos os dias. null = sem */
  lunch: TimeRange | null
}

export interface Block {
  id: string
  start: Date
  end: Date
  reason: string | null
}

export const WEEKDAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

/** Sem nada salvo, vale o que o app sempre sugeriu: todos os dias, das 6h às 21h. */
export const DEFAULT_WORKING_HOURS: WorkingHours = {
  days: Array.from({ length: 7 }, () => ({ start: 6 * 60, end: 21 * 60 })),
  lunch: null,
}

export const BLOCK_REASON_MAX = 60

/** "08:30" → 510. Fora do formato ou do dia → null. "24:00" vale como fim do dia. */
export function parseClock(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!m) return null
  const h = Number(m[1]), min = Number(m[2])
  if (min > 59 || h > 24 || (h === 24 && min > 0)) return null
  return h * 60 + min
}

/** 510 → "08:30" */
export function formatClock(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

function cleanRange(value: unknown): TimeRange | null {
  if (!value || typeof value !== 'object') return null
  const { start, end } = value as Record<string, unknown>
  if (!Number.isInteger(start) || !Number.isInteger(end)) return null
  const s = start as number, e = end as number
  return s >= 0 && e <= 24 * 60 && s < e ? { start: s, end: e } : null
}

/** Lê o que foi salvo. Texto vazio ou estragado volta ao padrão, para a agenda nunca sumir. */
export function parseWorkingHours(value: string | null | undefined): WorkingHours {
  if (!value?.trim()) return DEFAULT_WORKING_HOURS
  try {
    const raw = JSON.parse(value) as { days?: unknown; lunch?: unknown }
    if (!Array.isArray(raw.days) || raw.days.length !== 7) return DEFAULT_WORKING_HOURS
    return { days: raw.days.map(cleanRange), lunch: cleanRange(raw.lunch) }
  } catch {
    return DEFAULT_WORKING_HOURS
  }
}

export function serializeWorkingHours(hours: WorkingHours): string {
  return JSON.stringify({ days: hours.days, lunch: hours.lunch })
}

/** Problema no horário que a pessoa montou, ou null se está tudo certo. */
export function workingHoursProblem(hours: WorkingHours): string | null {
  if (hours.days.length !== 7) return 'Faltam dias da semana.'
  for (let i = 0; i < 7; i++) {
    const d = hours.days[i]
    if (d && d.start >= d.end) return `${WEEKDAY_NAMES[i]}: o fim precisa ser depois do começo.`
  }
  if (hours.days.every(d => d === null)) return 'Marque pelo menos um dia de atendimento.'
  if (hours.lunch && hours.lunch.start >= hours.lunch.end) return 'Almoço: o fim precisa ser depois do começo.'
  return null
}

/** Mesmo horário? Serve para saber se há algo a salvar. */
export function sameWorkingHours(a: WorkingHours, b: WorkingHours): boolean {
  return serializeWorkingHours(a) === serializeWorkingHours(b)
}

function minuteOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes()
}

function at(day: Date, minutes: number): Date {
  const d = new Date(day)
  d.setHours(0, 0, 0, 0)
  d.setMinutes(minutes)
  return d
}

/** Bloqueios que tocam o dia, inteiros ou em parte. */
export function blocksOnDay(blocks: Block[], day: Date): Block[] {
  const start = at(day, 0).getTime()
  const end = at(day, 24 * 60).getTime()
  return blocks.filter(b => b.start.getTime() < end && b.end.getTime() > start)
    .sort((a, b) => a.start.getTime() - b.start.getTime())
}

/** O que ocupa a agenda do dia além dos atendimentos: o almoço e os bloqueios. */
export function unavailableAsBusy(day: Date, hours: WorkingHours, blocks: Block[]): Busy[] {
  const list: Busy[] = []
  const today = hours.days[day.getDay()]
  if (hours.lunch && today) {
    list.push({ id: 'almoco', date: at(day, hours.lunch.start), status: 'SCHEDULED', duration: hours.lunch.end - hours.lunch.start })
  }
  for (const b of blocksOnDay(blocks, day)) {
    const minutes = Math.round((b.end.getTime() - b.start.getTime()) / 60_000)
    if (minutes > 0) list.push({ id: `bloqueio:${b.id}`, date: b.start, status: 'SCHEDULED', duration: minutes })
  }
  return list
}

export type HoursWarning =
  | { kind: 'folga' }
  | { kind: 'fora'; range: TimeRange }
  | { kind: 'almoco'; range: TimeRange }
  | { kind: 'bloqueio'; block: Block }

/**
 * Motivo para avisar antes de agendar neste horário, ou null se está dentro do expediente.
 * O atendimento inteiro (início mais duração) precisa caber.
 */
export function hoursWarning(date: Date, minutes: number, hours: WorkingHours, blocks: Block[]): HoursWarning | null {
  const startMs = date.getTime()
  const endMs = startMs + Math.max(0, minutes) * 60_000
  const block = blocks.find(b => startMs < b.end.getTime() && b.start.getTime() < Math.max(endMs, startMs + 1))
  if (block) return { kind: 'bloqueio', block }

  const range = hours.days[date.getDay()]
  if (!range) return { kind: 'folga' }
  const start = minuteOfDay(date)
  const end = start + Math.max(0, minutes)
  if (start < range.start || end > range.end) return { kind: 'fora', range }
  if (hours.lunch && start < hours.lunch.end && hours.lunch.start < Math.max(end, start + 1)) {
    return { kind: 'almoco', range: hours.lunch }
  }
  return null
}

/** Texto do aviso, para a folha de agendamento. */
export function warningText(w: HoursWarning): string {
  switch (w.kind) {
    case 'folga': return 'Este dia está marcado como folga.'
    case 'fora': return `Fica fora do horário de trabalho (${formatClock(w.range.start)} às ${formatClock(w.range.end)}).`
    case 'almoco': return `Pega o horário do almoço (${formatClock(w.range.start)} às ${formatClock(w.range.end)}).`
    case 'bloqueio': return `Horário bloqueado${w.block.reason ? `: ${w.block.reason}` : ''}.`
  }
}

/** Resumo do horário de um dia: "08:00 às 18:00" ou "Folga". */
export function dayHoursLabel(hours: WorkingHours, weekday: number): string {
  const r = hours.days[weekday]
  return r ? `${formatClock(r.start)} às ${formatClock(r.end)}` : 'Folga'
}

/** Faixa do bloqueio para mostrar: "12:00 às 14:00" ou "Dia todo". */
export function blockLabel(block: Block, day: Date): string {
  const dayStart = at(day, 0).getTime()
  const dayEnd = at(day, 24 * 60).getTime()
  const from = Math.max(block.start.getTime(), dayStart)
  const to = Math.min(block.end.getTime(), dayEnd)
  if (from === dayStart && to === dayEnd) return 'Dia todo'
  return `${formatClock(minuteOfDay(new Date(from)))} às ${to === dayEnd ? '24:00' : formatClock(minuteOfDay(new Date(to)))}`
}

/** Confere um bloqueio novo: devolve início e fim, ou a mensagem do problema. */
export function planBlock(day: Date, allDay: boolean, from: string, to: string): { start: Date; end: Date } | string {
  if (allDay) return { start: at(day, 0), end: at(day, 24 * 60) }
  const s = parseClock(from), e = parseClock(to)
  if (s === null || e === null) return 'Escolha o começo e o fim.'
  if (s >= e) return 'O fim precisa ser depois do começo.'
  return { start: at(day, s), end: at(day, e) }
}

/** Horários livres do dia dentro do expediente, sem o almoço e os bloqueios. Folga → nenhum. */
export function workingSlots(
  day: Date, busy: Busy[], intervalMinutes: number, hours: WorkingHours, blocks: Block[],
  opts: { excludeId?: string; duration?: number | null; stepMinutes?: number } = {},
): Date[] {
  const range = hours.days[day.getDay()]
  if (!range) return []
  return freeSlots(day, [...busy, ...unavailableAsBusy(day, hours, blocks)], intervalMinutes, { ...opts, range })
}

/** "2026-12-24T14:00-03:00": dia e hora do aparelho, com o fuso, para a página pública. */
export function toZonedIso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const offset = -date.getTimezoneOffset()
  const sign = offset >= 0 ? '+' : '-'
  const abs = Math.abs(offset)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
    + `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
}

/**
 * Horários livres dos próximos dias para a página pública: de hora em hora, dentro do expediente,
 * fora do almoço, dos bloqueios e dos atendimentos, a partir de 2 horas depois de agora.
 * Só dia e hora: nada de quem está marcado.
 */
export function pageFreeTimes(
  now: Date, days: number, busy: Busy[], intervalMinutes: number, hours: WorkingHours, blocks: Block[], max = 200,
): string[] {
  const from = now.getTime() + 2 * 3_600_000
  const out: string[] = []
  for (let i = 0; i < days && out.length < max; i++) {
    const day = at(now, 0)
    day.setDate(day.getDate() + i)
    for (const slot of workingSlots(day, busy, intervalMinutes, hours, blocks, { stepMinutes: 60 })) {
      if (slot.getTime() >= from && out.length < max) out.push(toZonedIso(slot))
    }
  }
  return out
}
