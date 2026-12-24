'use client'

import { useState } from 'react'
import { useToast } from '@/app/providers'
import { useUnsaved } from '@/components/ui/Sheet'
import { createService, errorMessage } from '@/lib/firestore'
import { useRefData } from '@/lib/refdata'
import { QUEUED_MESSAGE } from '@/lib/useWrite'
import { parseMoney } from '@/lib/domain/money'
import { findSameName, type ServiceItem } from '@/lib/domain/services'
import { cleanDuration } from '@/lib/domain/slots'

/**
 * Serviço novo dentro do agendamento: nome, preço e, se quiser, a duração. Ao salvar, já fica
 * marcado, sem perder a cliente e o horário escolhidos. O resto se ajusta em Ajustes › Serviços.
 */
export default function QuickServiceForm({ onCreated, onCancel }: { onCreated: (service: ServiceItem) => void; onCancel: () => void }) {
  const ref = useRefData()
  const { addToast } = useToast()
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [duration, setDuration] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  useUnsaved(!!(name.trim() || price.trim() || duration.trim()))

  const same = findSameName(ref.activeServices, name)

  const submit = async () => {
    setError('')
    const value = parseMoney(price)
    if (!name.trim()) return setError('Informe o nome do serviço')
    if (value === null) return setError('Informe o preço (pode ser 0)')
    const minutes = duration.trim() ? cleanDuration(Number(duration)) : null
    if (duration.trim() && minutes === null) return setError('A duração vai de 5 a 720 minutos')
    if (same) return
    setSaving(true)
    try {
      const { id, result } = await createService({ name, price: value, duration: minutes })
      addToast(result === 'queued' ? 'info' : 'success', result === 'queued' ? QUEUED_MESSAGE : `Serviço ${name.trim()} criado`)
      onCreated({ id, name: name.trim(), price: value, duration: minutes })
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível criar o serviço'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-2xl bg-soft/60 p-4 space-y-3">
      <p className="font-semibold">Novo serviço</p>
      <div>
        <label className="label" htmlFor="quick-service-name">Nome</label>
        <input
          id="quick-service-name" className="input" value={name} autoCapitalize="sentences"
          onChange={e => { setName(e.target.value); setError('') }} placeholder={`Ex.: ${ref.texts.examples.service}`}
        />
      </div>
      <div className="flex gap-2">
        <div className="flex-1 min-w-0">
          <label className="label" htmlFor="quick-service-price">Preço</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted">R$</span>
            <input
              id="quick-service-price" className="input pl-11 num" inputMode="decimal" value={price} placeholder="0"
              onChange={e => { setPrice(e.target.value); setError('') }}
            />
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <label className="label" htmlFor="quick-service-duration">Duração (min)</label>
          <input
            id="quick-service-duration" className="input num" inputMode="numeric" value={duration} placeholder="Opcional"
            onChange={e => { setDuration(e.target.value.replace(/\D/g, '')); setError('') }}
          />
        </div>
      </div>
      {same && (
        <div className="rounded-2xl bg-goldbg text-goldink p-3 text-[15px]">
          Já existe o serviço {same.name}.{' '}
          <button type="button" className="font-semibold underline" onClick={() => onCreated(same)}>Usar este</button>
        </div>
      )}
      {error && <p className="text-[14px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn-ghost flex-1" onClick={onCancel}>Voltar</button>
        <button type="button" aria-busy={saving} className="btn-primary flex-1" onClick={submit} disabled={saving || !!same}>
          {saving ? 'Salvando…' : 'Criar e marcar'}
        </button>
      </div>
    </div>
  )
}
