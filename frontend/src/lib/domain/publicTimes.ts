/**
 * Horários livres na página pública. Regras puras.
 *
 * O app manda só dia e hora (com o fuso: "2026-12-24T14:00-03:00"), nunca nome de ninguém.
 * O servidor das páginas (pasta pagina/) também usa este arquivo: não importe nada aqui.
 */

/** Dias para a frente que aparecem na página. */
export const TIMES_DAYS = 14
/** No máximo isso de horários guardados. */
export const TIMES_MAX = 200

const FORMAT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})([+-]\d{2}:\d{2})$/

/** Confere a lista que o app mandou: formato, sem repetidos, em ordem. Lança erro com o motivo. */
export function cleanTimes(raw: unknown): string[] {
  if (!Array.isArray(raw)) throw new Error('Lista de horários inválida.')
  if (raw.length > TIMES_MAX) throw new Error(`No máximo ${TIMES_MAX} horários.`)
  const ok = raw.filter((t): t is string => typeof t === 'string' && FORMAT.test(t) && !Number.isNaN(Date.parse(t)))
  if (ok.length !== raw.length) throw new Error('Há um horário fora do formato.')
  return [...new Set(ok)].sort((a, b) => Date.parse(a) - Date.parse(b))
}

/** Só os que ainda vão acontecer (com uma folga para a pessoa conseguir chegar) e dentro dos próximos dias. */
export function upcomingTimes(times: string[], now: number, leadMinutes = 60): string[] {
  const from = now + leadMinutes * 60_000
  const to = now + (TIMES_DAYS + 1) * 86_400_000
  return times.filter(t => {
    const at = Date.parse(t)
    return at >= from && at <= to
  })
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const LONG_WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

export interface TimeParts {
  iso: string
  /** "24/12" */
  date: string
  /** "14:00" */
  time: string
  /** "Qui" */
  weekday: string
  /** "quinta" */
  longWeekday: string
}

/** Lê dia e hora do jeito que a profissional marcou (no fuso dela), sem depender do fuso de quem abre. */
export function timeParts(iso: string): TimeParts {
  const m = FORMAT.exec(iso)
  if (!m) throw new Error('Horário fora do formato.')
  const [, y, mo, d, h, mi] = m
  const day = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d))).getUTCDay()
  return { iso, date: `${d}/${mo}`, time: `${h}:${mi}`, weekday: WEEKDAYS[day], longWeekday: LONG_WEEKDAYS[day] }
}

/** Agrupa por dia, na ordem. */
export function timesByDay(times: string[]): { label: string; times: TimeParts[] }[] {
  const days: { label: string; times: TimeParts[] }[] = []
  for (const t of times) {
    const p = timeParts(t)
    const label = `${p.weekday}, ${p.date}`
    const last = days[days.length - 1]
    if (last?.label === label) last.times.push(p)
    else days.push({ label, times: [p] })
  }
  return days
}

/** Mensagem que a pessoa manda ao tocar num horário. */
export function timeMessage(p: TimeParts): string {
  return `Oi! Vi a sua página e queria marcar um horário para ${p.longWeekday}, ${p.date}, às ${p.time}. Ainda está livre?`
}

/** Os dias e horários prontos para a página (PageContext.days). */
export function pageDays(times: string[]): { label: string; times: { time: string; message: string; iso: string }[] }[] {
  return timesByDay(times).map(d => ({ label: d.label, times: d.times.map(t => ({ time: t.time, message: timeMessage(t), iso: t.iso })) }))
}
