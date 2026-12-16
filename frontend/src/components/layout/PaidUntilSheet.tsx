'use client'

import { useState } from 'react'
import Sheet from '@/components/ui/Sheet'
import { errorMessage } from '@/lib/firestore'
import { savePaidUntil } from '@/lib/support'
import { parseDateInput, toDateInput } from '@/lib/domain/dates'
import { accessLabel, endOfPaidDay, GRACE_DAYS } from '@/lib/domain/subscription'
import type { SupportSpace } from '@/lib/domain/support'

/** O suporte muda até quando a assinatura está paga, ou tira o vencimento. */
export default function PaidUntilSheet({ space, onSaved, onClose }: {
  space: SupportSpace
  onSaved: (paidUntil: Date | null) => void
  onClose: () => void
}) {
  const [day, setDay] = useState(space.paidUntil ? toDateInput(space.paidUntil) : '')
  const [busy, setBusy] = useState<'save' | 'clear' | null>(null)
  const [error, setError] = useState('')

  const save = async (kind: 'save' | 'clear') => {
    const date = kind === 'save' ? parseDateInput(day) : null
    if (kind === 'save' && !date) return setError('Informe o dia do vencimento.')
    const paidUntil = date && endOfPaidDay(date)
    setError('')
    setBusy(kind)
    try {
      await savePaidUntil(space.ownerUid, paidUntil)
      onSaved(paidUntil)
      onClose()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(null)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Vencimento da assinatura"
      subtitle={`${space.name || 'Espaço sem nome'} · ${accessLabel(space.paidUntil, new Date())}`}
      footer={(
        <div className="flex gap-2">
          {space.paidUntil && (
            <button type="button" className="btn-soft flex-1" disabled={busy !== null} onClick={() => save('clear')}>
              {busy === 'clear' ? 'Salvando…' : 'Sem vencimento'}
            </button>
          )}
          <button type="button" className="btn-primary flex-1" disabled={busy !== null} onClick={() => save('save')}>
            {busy === 'save' ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      )}
    >
      <label className="label" htmlFor="paid-until">Pago até</label>
      <input id="paid-until" type="date" className="input" value={day} onChange={e => setDay(e.target.value)} />
      <p className="hint">
        Depois desse dia, a conta ainda grava por {GRACE_DAYS} dias. Em seguida, fica só para consulta, sem perder nada.
      </p>
      {error && <p role="alert" className="mt-2 text-[15px] text-red-600 dark:text-red-400">{error}</p>}
    </Sheet>
  )
}
