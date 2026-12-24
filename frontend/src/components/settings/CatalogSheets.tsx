'use client'

import { useState } from 'react'
import type { PaymentMethod, Service } from '@/types'
import Sheet, { useChanged } from '@/components/ui/Sheet'
import { saveService, savePaymentMethod, setPaymentMethodActive, setServiceActive } from '@/lib/firestore'
import { useRefData } from '@/lib/refdata'
import { useWrite } from '@/lib/useWrite'
import { moneyInput, parseMoney } from '@/lib/domain/money'
import { cleanDuration, formatDuration } from '@/lib/domain/slots'
import { FieldError, useFieldError } from '@/components/ui/FieldError'

export function ServiceSheet({ service, initial, onClose }: {
  service?: Service
  /** Serviço novo a partir de uma sugestão: nome e duração já preenchidos, o preço é ela que põe */
  initial?: { name: string; duration: number }
  onClose: () => void
}) {
  const { texts } = useRefData()
  const { busy, run } = useWrite()
  const [name, setName] = useState(service?.name ?? initial?.name ?? '')
  const [price, setPrice] = useState(service ? moneyInput(service.price) : '')
  const [duration, setDuration] = useState(service?.duration ? String(service.duration) : initial ? String(initial.duration) : '')
  const [error, setError] = useState('')
  const field = useFieldError()
  const dirty = useChanged([name, price, duration])

  const submit = async () => {
    setError('')
    field.clear()
    const value = parseMoney(price)
    if (!name.trim()) return field.fail('service-name', 'Informe o nome do serviço')
    if (value === null) return field.fail('service-price', 'Informe o preço (pode ser 0)')
    const minutes = duration.trim() ? cleanDuration(Number(duration)) : null
    if (duration.trim() && minutes === null) return field.fail('service-duration', 'A duração vai de 5 a 720 minutos')
    if (await run('save', () => saveService({ name, price: value, duration: minutes }, service?.id), service ? 'Serviço atualizado' : 'Serviço criado')) onClose()
  }

  const toggle = async () => {
    if (!service) return
    const next = !service.active
    if (await run('toggle', () => setServiceActive(service.id, next), next ? 'Serviço reativado' : 'Serviço desativado')) onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      dirty={dirty}
      title={service ? 'Editar serviço' : 'Novo serviço'}
      footer={
        <div className="space-y-2">
          {error && <p className="text-[15px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
          <div className="flex gap-2">
            {service && (
              <button type="button" className={service.active ? 'btn-danger' : 'btn-outline'} onClick={toggle} disabled={!!busy}>
                {service.active ? 'Desativar' : 'Reativar'}
              </button>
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
          <label className="label" htmlFor="service-name">Nome</label>
          <input id="service-name" {...field.props('service-name')} className="input" value={name} onChange={e => setName(e.target.value)} placeholder={`Ex.: ${texts.examples.service}`} />
          <FieldError id="service-name">{field.of('service-name')}</FieldError>
        </div>
        <div>
          <label className="label" htmlFor="service-price">Preço</label>
          <div className="relative w-44">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted">R$</span>
            <input id="service-price" {...field.props('service-price')} className="input pl-11 num" inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} placeholder="0" />
          </div>
          <FieldError id="service-price">{field.of('service-price')}</FieldError>
          <p className="hint">Sugerido no agendamento; dá para mudar o valor em cada atendimento.</p>
        </div>
        <div>
          <label className="label" htmlFor="service-duration">Duração</label>
          <div className="flex items-center gap-3">
            <input
              id="service-duration" {...field.props('service-duration')}
              className="input w-28 num"
              inputMode="numeric"
              value={duration}
              onChange={e => setDuration(e.target.value.replace(/\D/g, '').slice(0, 3))}
              placeholder="60"
            />
            <span className="text-[15px] text-muted">min{cleanDuration(Number(duration)) ? ` · ${formatDuration(Number(duration))}` : ''}</span>
          </div>
          <FieldError id="service-duration">{field.of('service-duration')}</FieldError>
          <p className="hint">Quanto tempo ocupa na agenda. Em branco, vale o intervalo entre atendimentos.</p>
        </div>
        {service && !service.active && (
          <p className="rounded-2xl bg-ink/[.05] p-3 text-[15px] text-muted">
            Desativado: não aparece no novo agendamento, mas continua no histórico.
          </p>
        )}
      </div>
    </Sheet>
  )
}

export function PaymentMethodSheet({ method, onClose }: { method?: PaymentMethod; onClose: () => void }) {
  const { busy, run } = useWrite()
  const [name, setName] = useState(method?.name ?? '')
  const [error, setError] = useState('')
  const field = useFieldError()
  const dirty = useChanged(name)

  const submit = async () => {
    setError('')
    field.clear()
    if (!name.trim()) return field.fail('pm-name', 'Informe o nome')
    if (await run('save', () => savePaymentMethod(name, method?.id), method ? 'Forma de pagamento atualizada' : 'Forma de pagamento criada')) onClose()
  }

  const toggle = async () => {
    if (!method) return
    const next = !method.active
    if (await run('toggle', () => setPaymentMethodActive(method.id, next), next ? 'Reativada' : 'Desativada')) onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      dirty={dirty}
      title={method ? 'Editar forma de pagamento' : 'Nova forma de pagamento'}
      footer={
        <div className="space-y-2">
          {error && <p className="text-[15px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
          <div className="flex gap-2">
            {method && (
              <button type="button" className={method.active ? 'btn-danger' : 'btn-outline'} onClick={toggle} disabled={!!busy}>
                {method.active ? 'Desativar' : 'Reativar'}
              </button>
            )}
            <button type="button" aria-busy={busy === 'save'} className="btn-primary flex-1" onClick={submit} disabled={!!busy}>
              {busy === 'save' ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 pt-1" onChange={field.onEdit}>
        <div>
          <label className="label" htmlFor="pm-name">Nome</label>
          <input id="pm-name" {...field.props('pm-name')} className="input" value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Pix" />
          <FieldError id="pm-name">{field.of('pm-name')}</FieldError>
        </div>
        <p className="text-[15px] text-muted">
          Desativar tira a forma das opções, mas o histórico continua mostrando o nome.
        </p>
      </div>
    </Sheet>
  )
}
