'use client'

import { useState } from 'react'
import type { Financial, FinancialType } from '@/types'
import Sheet, { useChanged } from '@/components/ui/Sheet'
import { useRefData } from '@/lib/refdata'
import { deleteEntry, saveEntry } from '@/lib/firestore'
import { useWrite } from '@/lib/useWrite'
import { parseDateInput, toDateInput } from '@/lib/domain/dates'
import { moneyInput, parseMoney } from '@/lib/domain/money'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, withCurrent } from './categories'
import { HoldButton } from '@/components/ui/HoldButton'
import { FieldError, useFieldError } from '@/components/ui/FieldError'

/** Lançamento avulso do Caixa (entrada ou saída), criado ou editado à mão. */
export default function EntrySheet({
  entry, type, onClose,
}: {
  entry?: Financial
  type: FinancialType
  onClose: () => void
}) {
  const ref = useRefData()
  const { busy, run } = useWrite()
  const kind: FinancialType = entry?.type ?? type
  const income = kind === 'INCOME'

  const [description, setDescription] = useState(entry?.description ?? '')
  const [value, setValue] = useState(entry ? moneyInput(entry.value) : '')
  const [day, setDay] = useState(toDateInput(entry?.day ?? new Date()))
  const [category, setCategory] = useState<string | null>(entry?.category ?? null)
  const [paymentMethodId, setPaymentMethodId] = useState<string | null>(entry?.paymentMethodId ?? null)
  const [error, setError] = useState('')
  const field = useFieldError()
  const dirty = useChanged([description, value, day, category, paymentMethodId])

  const categories = withCurrent(income ? INCOME_CATEGORIES : EXPENSE_CATEGORIES, entry?.category)
  const methods = ref.activePaymentMethods.some(p => p.id === paymentMethodId) || !paymentMethodId
    ? ref.activePaymentMethods
    : [...ref.activePaymentMethods, ...ref.paymentMethods.filter(p => p.id === paymentMethodId)]

  const submit = async () => {
    setError('')
    field.clear()
    const amount = parseMoney(value)
    const date = parseDateInput(day)
    if (!description.trim()) return field.fail('entry-desc', 'Informe a descrição')
    if (amount === null || amount <= 0) return field.fail('entry-value', 'Informe um valor maior que zero')
    if (!date) return field.fail('entry-day', 'Informe a data')
    const ok = await run(
      'save',
      () => saveEntry({ type: kind, description, value: amount, day: date, category, paymentMethodId }, entry?.id),
      entry ? 'Lançamento atualizado' : income ? 'Entrada lançada' : 'Saída lançada',
    )
    if (ok) onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      dirty={dirty}
      title={entry ? 'Editar lançamento' : income ? 'Nova entrada' : 'Nova saída'}
      footer={
        <div className="space-y-2">
          {error && <p className="text-[15px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
          <div className="flex gap-2">
            {entry && (
              <HoldButton
                className="btn-danger"
                disabled={!!busy}
                busy={busy === 'delete'}
                hint="Segure o botão para excluir o lançamento."
                onConfirm={async () => {
                  if (await run('delete', () => deleteEntry(entry.id), 'Lançamento excluído')) onClose()
                }}
              >
                Excluir
              </HoldButton>
            )}
            <button type="button" aria-busy={busy === 'save'} className="btn-primary flex-1" onClick={submit} disabled={!!busy}>
              {busy === 'save' ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-5 pt-1" onChange={field.onEdit}>
        <div>
          <label className="label" htmlFor="entry-desc">Descrição</label>
          <input id="entry-desc" {...field.props('entry-desc')} className="input" value={description} onChange={e => setDescription(e.target.value)} placeholder={income ? `Ex.: ${ref.texts.examples.sale}` : 'Ex.: aluguel da sala'} />
          <FieldError id="entry-desc">{field.of('entry-desc')}</FieldError>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label" htmlFor="entry-value">Valor</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted">R$</span>
              <input id="entry-value" {...field.props('entry-value')} className="input pl-11 num" inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} placeholder="0" />
            </div>
            <FieldError id="entry-value">{field.of('entry-value')}</FieldError>
          </div>
          <div>
            <label className="label" htmlFor="entry-day">Data</label>
            <input id="entry-day" {...field.props('entry-day')} type="date" className="input" value={day} onChange={e => setDay(e.target.value)} />
            <FieldError id="entry-day">{field.of('entry-day')}</FieldError>
          </div>
        </div>
        <div>
          <span className="label">Categoria</span>
          <div className="flex flex-wrap gap-2">
            {categories.map(c => (
              <button key={c} type="button" className="chip" aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}>{c}</button>
            ))}
          </div>
        </div>
        <div>
          <span className="label">Forma de pagamento</span>
          <div className="flex flex-wrap gap-2">
            {methods.map(p => (
              <button key={p.id} type="button" className="chip" aria-pressed={paymentMethodId === p.id} onClick={() => setPaymentMethodId(p.id)}>{p.name}</button>
            ))}
            <button type="button" className="chip" aria-pressed={paymentMethodId === null} onClick={() => setPaymentMethodId(null)}>Sem forma</button>
          </div>
        </div>
      </div>
    </Sheet>
  )
}
