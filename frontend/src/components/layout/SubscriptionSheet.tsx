'use client'

import { useState } from 'react'
import Sheet from '@/components/ui/Sheet'
import { errorMessage } from '@/lib/firestore'
import { saveSubscription } from '@/lib/support'
import { formatCurrency } from '@/lib/utils'
import { parseDateInput, toDateInput } from '@/lib/domain/dates'
import { moneyInput, parseMoney } from '@/lib/domain/money'
import { accessLabel, endOfPaidDay, GRACE_DAYS, MIN_PRICE, PLANS, type Subscription } from '@/lib/domain/subscription'
import type { SupportSpace } from '@/lib/domain/support'

/** O suporte muda até quando vai o acesso, ou tira o vencimento, e o preço combinado. */
export default function SubscriptionSheet({ space, onSaved, onClose }: {
  space: SupportSpace
  onSaved: (change: Pick<Subscription, 'paidUntil' | 'monthlyPrice'>) => void
  onClose: () => void
}) {
  const [day, setDay] = useState(space.paidUntil ? toDateInput(space.paidUntil) : '')
  const [price, setPrice] = useState(moneyInput(space.monthlyPrice))
  const [busy, setBusy] = useState<'save' | 'clear' | null>(null)
  const [error, setError] = useState('')

  const save = async (kind: 'save' | 'clear') => {
    const date = kind === 'save' ? parseDateInput(day) : null
    if (kind === 'save' && !date) return setError('Informe o dia do vencimento.')
    const monthlyPrice = price.trim() ? parseMoney(price) : null
    if (price.trim() && !monthlyPrice) return setError('Confira o preço combinado, ou deixe vazio.')
    if (monthlyPrice && monthlyPrice < MIN_PRICE) return setError(`O Asaas não cobra menos que ${formatCurrency(MIN_PRICE)}. Combine um preço maior, ou deixe vazio.`)
    const change = { paidUntil: date && endOfPaidDay(date), monthlyPrice }
    setError('')
    setBusy(kind)
    try {
      await saveSubscription(space.ownerUid, change)
      onSaved(change)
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
      title="Assinatura"
      subtitle={`${space.name || 'Espaço sem nome'} · ${accessLabel(space.paidUntil, new Date())}`}
      footer={(
        <div className="flex gap-2">
          {space.paidUntil && (
            <button type="button" aria-busy={busy === 'clear'} className="btn-soft flex-1" disabled={busy !== null} onClick={() => save('clear')}>
              {busy === 'clear' ? 'Salvando…' : 'Sem vencimento'}
            </button>
          )}
          <button type="button" aria-busy={busy === 'save'} className="btn-primary flex-1" disabled={busy !== null} onClick={() => save('save')}>
            {busy === 'save' ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      )}
    >
      <label className="label" htmlFor="paid-until">Acesso até</label>
      <input id="paid-until" type="date" className="input" value={day} onChange={e => setDay(e.target.value)} />
      <p className="hint">
        Depois desse dia, a conta ainda grava por {GRACE_DAYS} dias. Em seguida, fica só para consulta, sem perder nada.
      </p>

      <label className="label mt-5" htmlFor="monthly-price">Preço mensal combinado</label>
      <input
        id="monthly-price"
        className="input num"
        inputMode="decimal"
        autoComplete="off"
        placeholder={`Vazio: ${formatCurrency(PLANS.mensal.price)}`}
        value={price}
        onChange={e => setPrice(e.target.value)}
      />
      <p className="hint">
        O mínimo é {formatCurrency(MIN_PRICE)}. Com preço combinado, só existe o plano mensal. Vale a partir da próxima vez que a pessoa assinar ou trocar de plano.
      </p>

      {space.paidUntil && (
        <p className="hint">
          <b>Sem vencimento</b> libera a conta de graça, mas não cancela a assinatura. Se houver uma, cancele no painel do Asaas.
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-[15px] text-red-600 dark:text-red-400">{error}</p>}
    </Sheet>
  )
}
