'use client'

import { useEffect, useState } from 'react'
import type { InventoryItem } from '@/types'
import Sheet, { useChanged } from '@/components/ui/Sheet'
import { Loading } from '@/components/ui/bits'
import { useInventoryItem } from '@/lib/live'
import { deletePurchase, savePurchase } from '@/lib/firestore'
import { useWrite } from '@/lib/useWrite'
import { parseDateInput, toDateInput } from '@/lib/domain/dates'
import { moneyInput, parseMoney } from '@/lib/domain/money'
import { useRefData } from '@/lib/refdata'
import { withCurrent } from './categories'
import { cleanQuantity } from '@/lib/domain/stock'
import { HoldButton } from '@/components/ui/HoldButton'
import { FieldError, useFieldError } from '@/components/ui/FieldError'

function PurchaseForm({ item, onClose }: { item?: InventoryItem; onClose: () => void }) {
  const { texts } = useRefData()
  const { busy, run } = useWrite()
  const [name, setName] = useState(item?.name ?? '')
  const [value, setValue] = useState(item ? moneyInput(item.value) : '')
  // Dia exibido (compras antigas gravadas à meia-noite em UTC aparecem no dia certo)
  const [day, setDay] = useState(toDateInput(item?.day ?? new Date()))
  const [category, setCategory] = useState<string | null>(item?.category ?? null)
  const [notes, setNotes] = useState(item?.notes ?? '')
  const [quantity, setQuantity] = useState(item?.quantity != null ? String(item.quantity) : '')
  const [minQuantity, setMinQuantity] = useState(item?.minQuantity != null ? String(item.minQuantity) : '')
  const [error, setError] = useState('')
  const field = useFieldError()
  const dirty = useChanged([name, value, day, category, notes, quantity, minQuantity])

  const submit = async () => {
    setError('')
    field.clear()
    const amount = parseMoney(value)
    const date = parseDateInput(day)
    if (!name.trim()) return field.fail('purchase-name', 'Informe o produto')
    if (amount === null || amount <= 0) return field.fail('purchase-value', 'Informe um valor maior que zero')
    if (!date) return field.fail('purchase-day', 'Informe a data da compra')
    const qty = cleanQuantity(quantity), min = cleanQuantity(minQuantity)
    if (quantity.trim() && qty === null) return field.fail('purchase-qty', 'Unidades: use um número inteiro de 0 a 9999')
    if (minQuantity.trim() && min === null) return field.fail('purchase-min', 'Aviso: use um número inteiro de 0 a 9999')
    if (min !== null && qty === null) return field.fail('purchase-qty', 'Para avisar, informe as unidades')
    const ok = await run('save', () => savePurchase({ name, value: amount, day: date, category, notes: notes || null, quantity: qty, minQuantity: min }, item),
      item ? 'Compra atualizada' : 'Compra lançada, com a saída no Caixa')
    if (ok) onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      dirty={dirty}
      title={item ? 'Editar compra' : 'Nova compra'}
      subtitle="A saída entra no Caixa na data da compra."
      footer={
        <div className="space-y-2">
          {error && <p className="text-[15px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
          <div className="flex gap-2">
            {item && (
              <HoldButton
                className="btn-danger"
                disabled={!!busy}
                busy={busy === 'delete'}
                hint="Segure o botão para excluir a compra. A saída dela também sai do Caixa."
                onConfirm={async () => {
                  if (await run('delete', () => deletePurchase(item), 'Compra excluída')) onClose()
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
          <label className="label" htmlFor="purchase-name">Produto</label>
          <input id="purchase-name" {...field.props('purchase-name')} className="input" value={name} onChange={e => setName(e.target.value)} placeholder={`Ex.: ${texts.examples.purchase}`} />
          <FieldError id="purchase-name">{field.of('purchase-name')}</FieldError>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label" htmlFor="purchase-value">Valor</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted">R$</span>
              <input id="purchase-value" {...field.props('purchase-value')} className="input pl-11 num" inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} placeholder="0" />
            </div>
            <FieldError id="purchase-value">{field.of('purchase-value')}</FieldError>
          </div>
          <div>
            <label className="label" htmlFor="purchase-day">Data</label>
            <input id="purchase-day" {...field.props('purchase-day')} type="date" className="input" value={day} onChange={e => setDay(e.target.value)} />
            <FieldError id="purchase-day">{field.of('purchase-day')}</FieldError>
          </div>
        </div>
        <div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor="purchase-qty">{item ? 'Unidades que restam' : 'Unidades'}</label>
              <input id="purchase-qty" {...field.props('purchase-qty')} className="input num" inputMode="numeric" value={quantity} onChange={e => setQuantity(e.target.value)} placeholder="Opcional" />
              <FieldError id="purchase-qty">{field.of('purchase-qty')}</FieldError>
            </div>
            <div>
              <label className="label" htmlFor="purchase-min">Avisar com</label>
              <input id="purchase-min" {...field.props('purchase-min')} className="input num" inputMode="numeric" value={minQuantity} onChange={e => setMinQuantity(e.target.value)} placeholder="Ex.: 1" />
              <FieldError id="purchase-min">{field.of('purchase-min')}</FieldError>
            </div>
          </div>
          <p className="hint">Com unidades, o produto entra no estoque e o botão “Usei 1” vai baixando. A tela Hoje avisa quando chegar no número de aviso.</p>
        </div>
        <div>
          <span className="label">Categoria</span>
          <div className="flex flex-wrap gap-2">
            {withCurrent(texts.purchaseCategories, item?.category).map(c => (
              <button key={c} type="button" className="chip" aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}>{c}</button>
            ))}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="purchase-notes">Observação</label>
          <textarea id="purchase-notes" className="input py-3 min-h-[80px]" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Ex.: loja, cor, validade" />
        </div>
      </div>
    </Sheet>
  )
}

/** Compra de material: grava a compra e a saída do Caixa juntas. */
export default function PurchaseSheet({
  item, itemId, onClose, onMissing,
}: {
  item?: InventoryItem
  /** Aberta a partir de uma saída do Caixa: carrega a compra pelo id */
  itemId?: string
  onClose: () => void
  /** A compra não existe mais (só a saída ficou) */
  onMissing?: () => void
}) {
  const loaded = useInventoryItem(item ? null : itemId ?? null)
  const missing = !item && !!itemId && !loaded.loading && loaded.data === null

  useEffect(() => {
    if (missing) onMissing?.()
  }, [missing, onMissing])

  if (item || !itemId) return <PurchaseForm item={item} onClose={onClose} />
  if (loaded.data) return <PurchaseForm item={loaded.data} onClose={onClose} />
  if (missing) return null
  return <Sheet open onClose={onClose} title="Compra"><Loading /></Sheet>
}
