'use client'

import { useEffect, useState } from 'react'
import { Switch } from '@/components/ui/bits'
import { saveSetting } from '@/lib/firestore'
import { useRefData } from '@/lib/refdata'
import { useWrite } from '@/lib/useWrite'
import { SETTING_KEYS } from '@/lib/domain/messages'
import {
  formatClock, parseClock, sameWorkingHours, serializeWorkingHours, WEEKDAY_NAMES, workingHoursProblem,
  type TimeRange, type WorkingHours,
} from '@/lib/domain/workingHours'

/** Segunda primeiro, domingo por último: é assim que a semana de trabalho costuma ser pensada. */
const ORDER = [1, 2, 3, 4, 5, 6, 0]
const NEW_DAY: TimeRange = { start: 9 * 60, end: 18 * 60 }
const NEW_LUNCH: TimeRange = { start: 12 * 60, end: 13 * 60 }

function RangeInputs({ label, range, onChange }: { label: string; range: TimeRange; onChange: (r: TimeRange) => void }) {
  const set = (key: keyof TimeRange, value: string) => {
    const minutes = parseClock(value)
    if (minutes !== null) onChange({ ...range, [key]: minutes })
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <input type="time" className="input w-[7.5rem] num px-2" aria-label={`${label}: começo`} value={formatClock(range.start)} onChange={e => set('start', e.target.value)} />
      <span className="text-[15px] text-muted">às</span>
      <input type="time" className="input w-[7.5rem] num px-2" aria-label={`${label}: fim`} value={formatClock(range.end)} onChange={e => set('end', e.target.value)} />
    </span>
  )
}

/** Ajustes › Horário de trabalho: dias e horário de atendimento, e o almoço. */
export default function WorkingHoursEditor() {
  const ref = useRefData()
  const { busy, run } = useWrite()
  const saved = ref.settings.workingHours
  const [hours, setHours] = useState<WorkingHours>(saved)
  useEffect(() => setHours(saved), [saved])
  const problem = workingHoursProblem(hours)
  const changed = !sameWorkingHours(hours, saved)

  const setDay = (weekday: number, range: TimeRange | null) =>
    setHours(h => ({ ...h, days: h.days.map((d, i) => (i === weekday ? range : d)) }))

  return (
    <section className="card p-4 sm:p-5 space-y-4">
      <div>
        <h2 className="font-semibold text-[17px]">Dias e horários</h2>
        <p className="text-[15px] text-muted">
          O app só sugere horários dentro do expediente e fora do almoço. Dá para agendar fora dele: o app avisa antes.
        </p>
      </div>
      <ul className="divide-y divide-line -mx-1">
        {ORDER.map(weekday => {
          const range = hours.days[weekday]
          return (
            <li key={weekday} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 px-1">
              <Switch id={`atende-${weekday}`} checked={!!range} onChange={on => setDay(weekday, on ? NEW_DAY : null)} label={`Atende ${WEEKDAY_NAMES[weekday].toLowerCase()}`} />
              <label htmlFor={`atende-${weekday}`} className="w-[4.5rem] font-semibold cursor-pointer">{WEEKDAY_NAMES[weekday]}</label>
              {range
                ? <RangeInputs label={WEEKDAY_NAMES[weekday]} range={range} onChange={r => setDay(weekday, r)} />
                : <span className="text-[15px] text-muted">Folga</span>}
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3">
        <Switch id="tem-almoco" checked={!!hours.lunch} onChange={on => setHours(h => ({ ...h, lunch: on ? NEW_LUNCH : null }))} label="Tem almoço" />
        <label htmlFor="tem-almoco" className="w-[4.5rem] font-semibold cursor-pointer">Almoço</label>
        {hours.lunch
          ? <RangeInputs label="Almoço" range={hours.lunch} onChange={r => setHours(h => ({ ...h, lunch: r }))} />
          : <span className="text-[15px] text-muted">Sem horário fixo</span>}
      </div>
      {problem && <p className="text-[14px] text-red-600 dark:text-red-400" role="alert">{problem}</p>}
      <button
        aria-busy={!!busy}
        type="button"
        className="btn-primary w-full"
        disabled={!!problem || !changed || !!busy}
        onClick={() => run('hours', () => saveSetting(SETTING_KEYS.workingHours, serializeWorkingHours(hours)), 'Horário salvo')}
      >
        {busy ? 'Salvando…' : 'Salvar horário'}
      </button>
    </section>
  )
}
