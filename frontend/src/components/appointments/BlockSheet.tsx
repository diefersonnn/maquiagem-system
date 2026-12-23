'use client'

import { useState } from 'react'
import Sheet, { useChanged } from '@/components/ui/Sheet'
import { Switch } from '@/components/ui/bits'
import { saveBlock } from '@/lib/firestore'
import { useWrite } from '@/lib/useWrite'
import { longDay } from '@/lib/domain/dates'
import { capitalize } from '@/lib/domain/text'
import { BLOCK_REASON_MAX, planBlock } from '@/lib/domain/workingHours'

/** Bloquear um horário (ou o dia todo) na agenda: o app para de sugerir e avisa antes de agendar. */
export default function BlockSheet({ day, onClose }: { day: Date; onClose: () => void }) {
  const { busy, run } = useWrite()
  const [allDay, setAllDay] = useState(false)
  const [from, setFrom] = useState('12:00')
  const [to, setTo] = useState('13:00')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const dirty = useChanged([allDay, from, to, reason])

  const submit = async () => {
    const plan = planBlock(day, allDay, from, to)
    if (typeof plan === 'string') return setError(plan)
    setError('')
    if (await run('block', () => saveBlock({ ...plan, reason }), 'Horário bloqueado')) onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      dirty={dirty}
      title="Bloquear horário"
      subtitle={capitalize(longDay(day))}
      footer={
        <div className="space-y-3">
          {error && <p className="text-[15px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
          <button type="button" aria-busy={!!busy} className="btn-primary w-full" onClick={submit} disabled={!!busy}>
            {busy ? 'Salvando…' : 'Bloquear'}
          </button>
        </div>
      }
    >
      <div className="space-y-5 pt-1">
        <div className="flex items-center gap-3">
          <label htmlFor="bloqueio-dia-todo" className="flex-1 cursor-pointer">
            <span className="block font-semibold">Dia todo</span>
            <span className="block text-[15px] text-muted">Folga, viagem, feriado</span>
          </label>
          <Switch id="bloqueio-dia-todo" checked={allDay} onChange={setAllDay} label="Dia todo" />
        </div>
        {!allDay && (
          <div className="flex items-center gap-2">
            <input type="time" className="input w-[7.5rem] num px-2" aria-label="Começo do bloqueio" value={from} onChange={e => setFrom(e.target.value)} />
            <span className="text-[15px] text-muted">às</span>
            <input type="time" className="input w-[7.5rem] num px-2" aria-label="Fim do bloqueio" value={to} onChange={e => setTo(e.target.value)} />
          </div>
        )}
        <div>
          <label htmlFor="block-reason" className="label">Motivo (opcional)</label>
          <input
            id="block-reason"
            className="input"
            maxLength={BLOCK_REASON_MAX}
            placeholder="Ex.: consulta, curso, almoço com a família"
            value={reason}
            onChange={e => setReason(e.target.value)}
          />
          <p className="text-[14px] text-muted mt-1.5">Só você vê. Não escreva dados de clientes aqui.</p>
        </div>
      </div>
    </Sheet>
  )
}
