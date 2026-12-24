'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { addDays, endOfDay, format, startOfDay } from 'date-fns'
import { AlertTriangle, MessageSquarePlus, Plus } from 'lucide-react'
import type { AppointmentStatus, AppointmentView } from '@/types'
import Sheet, { useChanged } from '@/components/ui/Sheet'
import { Avatar } from '@/components/ui/bits'
import { errorProps, FieldError, focusField } from '@/components/ui/FieldError'
import ClientContact from '@/components/clients/ClientContact'
import ClientPicker from '@/components/clients/ClientPicker'
import QuickServiceForm from './QuickServiceForm'
import { useToast } from '@/app/providers'
import { toView, useRefData } from '@/lib/refdata'
import { useAppointmentsBetween, useBlocksFrom, useClientAppointments, useClientPackages } from '@/lib/live'
import { ConflictError, errorMessage, saveAppointment } from '@/lib/firestore'
import { rememberRecentClient } from '@/lib/hooks'
import { QUEUED_MESSAGE } from '@/lib/useWrite'
import { cn, formatCurrency, formatTime } from '@/lib/utils'
import { fullName } from '@/lib/domain/clients'
import {
  combineDateTime, longDay, nextSaturdayAfterTomorrow, parseDateInput, toDateInput, toTimeInput,
} from '@/lib/domain/dates'
import { moneyInput, parseMoney } from '@/lib/domain/money'
import { cleanDuration, endOf, findConflict, formatDuration, occupiedMinutes } from '@/lib/domain/slots'
import { blocksOnDay, hoursWarning, warningText, workingSlots } from '@/lib/domain/workingHours'
import { combineServices, toggleService, type ServiceItem } from '@/lib/domain/services'
import { ALL_STATUSES, isOpen, STATUS_LABEL } from '@/lib/domain/status'
import { capitalize } from '@/lib/domain/text'
import { packageProgress, usablePackages } from '@/lib/domain/packages'

export interface BookingPrefill {
  clientId?: string
  date?: Date
  /** A data já traz o horário (ex.: "Encaixar" num horário livre) */
  withTime?: boolean
}

type Field = 'client' | 'service' | 'day' | 'time' | 'value' | 'duration' | 'deposit'

/** Com data-field, o campo é achado ao tocar em Agendar. */
const fieldProps = (field: Field, error?: string) => ({ 'data-field': field, ...errorProps(`booking-${field}`, error) })

function Section({ title, children, field, error }: { title: string; children: React.ReactNode; field?: Field; error?: string }) {
  // Nos campos de botões não há um campo só para carregar o erro: quem o anuncia é o grupo
  const group = field === 'service' ? { role: 'group', 'aria-label': title, 'aria-describedby': errorProps('booking-service', error)['aria-describedby'] } : {}
  return (
    <section className="space-y-2.5" data-field={field} {...group}>
      <h3 className="label mb-0">{title}</h3>
      {field && <FieldError id={`booking-${field}`}>{error}</FieldError>}
      {children}
    </section>
  )
}

/** Novo agendamento, edição ou remarcação, numa folha que sobe de baixo. */
export default function BookingSheet({
  appointment, prefill, focus, onClose,
}: {
  appointment?: AppointmentView
  prefill?: BookingPrefill
  focus?: 'date'
  onClose: () => void
}) {
  const ref = useRefData()
  const { addToast } = useToast()
  const [now] = useState(() => new Date())
  const editing = !!appointment
  const start = appointment?.date ?? prefill?.date ?? null

  const [clientId, setClientId] = useState(appointment?.clientId ?? prefill?.clientId ?? '')
  const [serviceIds, setServiceIds] = useState<string[]>(
    appointment?.services?.length ? appointment.services.map(s => s.id) : appointment?.serviceId ? [appointment.serviceId] : [],
  )
  const [day, setDay] = useState(toDateInput(start ?? now))
  const [time, setTime] = useState(start && (editing || prefill?.withTime) ? toTimeInput(start) : '')
  const [value, setValue] = useState(appointment ? moneyInput(appointment.value) : '')
  const [valueEdited, setValueEdited] = useState(editing)
  const [duration, setDuration] = useState(appointment?.duration ? String(appointment.duration) : '')
  const [durationEdited, setDurationEdited] = useState(editing)
  const [paymentMethodId, setPaymentMethodId] = useState<string | null>(appointment?.paymentMethodId ?? null)
  const [hasDeposit, setHasDeposit] = useState((appointment?.deposit ?? 0) > 0)
  const [deposit, setDeposit] = useState(appointment?.deposit ? moneyInput(appointment.deposit) : '')
  const [notes, setNotes] = useState(appointment?.notes ?? '')
  const [showNotes, setShowNotes] = useState(!!appointment?.notes)
  const [status, setStatus] = useState<AppointmentStatus>(appointment?.status ?? 'SCHEDULED')
  const [packageId, setPackageId] = useState<string | null>(appointment?.packageId ?? null)
  const [pastOutcome, setPastOutcome] = useState<'COMPLETED' | 'NO_SHOW'>('COMPLETED')
  const [saving, setSaving] = useState(false)
  const dirty = useChanged([clientId, serviceIds, day, time, value, duration, paymentMethodId, hasDeposit, deposit, notes, status, packageId])
  const [error, setError] = useState('')
  // O que o servidor achou ao gravar, e para qual horário
  const [conflict, setConflict] = useState<{ apt: AppointmentView; at: number } | null>(null)
  const [tried, setTried] = useState(false)

  const client = clientId ? ref.clientsById.get(clientId) ?? null : null
  // Serviço apagado do cadastro: usa o que ficou gravado no atendimento
  const chosen = serviceIds.map(id => {
    const s = ref.servicesById.get(id)
    const saved = appointment?.services?.find(x => x.id === id)
    if (s) return { id, name: s.name, price: saved?.price ?? s.price, duration: s.duration ?? null }
    if (saved) return saved
    return id === appointment?.serviceId ? { id, name: appointment.serviceLabel, price: appointment.value, duration: appointment.duration ?? null } : null
  }).filter((s): s is NonNullable<typeof s> => !!s)
  const combined = combineServices(chosen, ref.settings.intervalMinutes)
  const dayDate = parseDateInput(day)
  const when = time ? combineDateTime(day, time) : null
  const isPast = !!when && when.getTime() < Date.now()
  const parsedDuration = duration.trim() ? cleanDuration(Number(duration)) : null

  // Dias rápidos: hoje, amanhã e o próximo sábado (74% dos atendimentos são aos sábados)
  const dayChips = useMemo(() => {
    const today = startOfDay(now)
    const saturday = nextSaturdayAfterTomorrow(now)
    return [
      { label: 'Hoje', value: toDateInput(today) },
      { label: 'Amanhã', value: toDateInput(addDays(today, 1)) },
      { label: `Sáb ${format(saturday, 'd')}`, value: toDateInput(saturday) },
    ]
  }, [now])
  const [otherDay, setOtherDay] = useState(() => !dayChips.some(c => c.value === day))

  // Atendimentos do dia escolhido, para sugerir só horários livres
  const dayApts = useAppointmentsBetween(dayDate ? startOfDay(dayDate) : null, dayDate ? endOfDay(dayDate) : null)
  const dayBlocks = useBlocksFrom(dayDate ? startOfDay(dayDate) : null)
  const blocks = useMemo(() => (dayDate ? blocksOnDay(dayBlocks.data ?? [], dayDate) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [day, dayBlocks.data])
  const hours = ref.settings.workingHours
  const slots = useMemo(
    () => (dayDate && dayApts.data
      ? workingSlots(dayDate, dayApts.data, ref.settings.intervalMinutes, hours, blocks, { excludeId: appointment?.id, duration: parsedDuration })
      : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [day, dayApts.data, ref.settings.intervalMinutes, hours, blocks, appointment?.id, parsedDuration],
  )
  // Fora do expediente, no almoço, na folga ou num bloqueio: avisa, mas deixa agendar
  const outside = when && !isPast ? hoursWarning(when, occupiedMinutes(parsedDuration, ref.settings.intervalMinutes), hours, blocks) : null

  // Leva a faixa de horários até o primeiro horário útil (agora, se for hoje; senão 9h)
  const slotsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = slotsRef.current
    if (!box || !slots.length) return
    const target = time
      || (day === toDateInput(new Date()) ? format(new Date(), 'HH:mm') : '09:00')
    const chips = Array.from(box.querySelectorAll<HTMLElement>('[data-time]'))
    const el = chips.find(c => (c.dataset.time ?? '') >= target) ?? chips[chips.length - 1]
    if (el) box.scrollLeft = Math.max(0, el.offsetLeft - box.offsetLeft - 16)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots.length, day])

  const services = [...ref.activeServices, ...serviceIds.map(id => ref.servicesById.get(id)).filter((s): s is NonNullable<typeof s> => !!s && !s.active)]
  const methods = ref.activePaymentMethods.some(p => p.id === paymentMethodId) || !paymentMethodId
    ? ref.activePaymentMethods
    : [...ref.activePaymentMethods, ...ref.paymentMethods.filter(p => p.id === paymentMethodId)]

  const pickService = (id: string, created?: ServiceItem) => {
    const ids = created && serviceIds.includes(id) ? serviceIds : toggleService(serviceIds, id)
    setServiceIds(ids)
    // O serviço recém-criado pode ainda não ter chegado à lista: usa o que a folha acabou de gravar
    const items = ids.map(i => (created?.id === i ? created : ref.servicesById.get(i))).filter((s): s is NonNullable<typeof s> => !!s)
    const next = combineServices(items, ref.settings.intervalMinutes)
    if (!valueEdited) setValue(next ? moneyInput(next.price) : '')
    if (!durationEdited) setDuration(next?.duration ? String(next.duration) : '')
  }
  const [creatingService, setCreatingService] = useState(false)

  // Pacotes da cliente que servem para o serviço escolhido (só com um serviço)
  const clientPackages = useClientPackages(clientId || null)
  const clientApts = useClientAppointments(clientId || null)
  const packageOptions = useMemo(() => {
    if (serviceIds.length !== 1) return []
    const pkgs = clientPackages.data ?? []
    const apts = clientApts.data ?? []
    const usable = usablePackages(pkgs, serviceIds[0], apts, now, appointment?.id)
    const current = pkgs.find(p => p.id === packageId && !usable.includes(p))
    return (current ? [current, ...usable] : usable).map(p => ({ pkg: p, progress: packageProgress(p, apts, now, appointment?.id) }))
  }, [serviceIds, clientPackages.data, clientApts.data, now, appointment?.id, packageId])
  // Trocou de cliente ou de serviço e o pacote não serve mais
  useEffect(() => {
    if (packageId && clientPackages.data && !packageOptions.some(o => o.pkg.id === packageId)) setPackageId(null)
  }, [packageId, packageOptions, clientPackages.data])

  const choosePackage = (id: string | null) => {
    setPackageId(id)
    if (id) {
      setValue(moneyInput(0))
      setValueEdited(true)
      setHasDeposit(false)
      setDeposit('')
    } else {
      setValue(combined ? moneyInput(combined.price) : '')
      setValueEdited(false)
    }
  }

  const parsedValue = parseMoney(value)
  const finalStatus: AppointmentStatus = editing ? status : isPast ? pastOutcome : 'SCHEDULED'

  const depositValue = hasDeposit ? parseMoney(deposit) : 0

  // Horário já ocupado neste dia: avisa na hora, com os atendimentos que a folha já carregou
  const taken = when && !isPast && isOpen(finalStatus)
    ? findConflict(when, dayApts.data ?? [], ref.settings.intervalMinutes, appointment?.id, parsedDuration)
    : null
  const lateConflict = !taken && conflict && conflict.at === when?.getTime() ? conflict.apt : null

  const missing: Partial<Record<Field, string>> = {}
  if (!client) missing.client = 'Escolha quem vai receber o atendimento'
  if (!combined) missing.service = 'Escolha o serviço'
  if (!dayDate) missing.day = 'Escolha o dia'
  if (!when) missing.time = 'Escolha o horário'
  // Sem serviço o valor ainda está vazio: escolher o serviço já preenche
  if (parsedValue === null && (combined || value.trim())) missing.value = value.trim() ? 'Valor inválido' : 'Informe o valor (pode ser 0)'
  if (duration.trim() && parsedDuration === null) missing.duration = 'A duração vai de 5 a 720 minutos'
  if (depositValue === null) missing.deposit = 'Informe o valor do sinal'
  else if (parsedValue !== null && depositValue > parsedValue) missing.deposit = 'O sinal não pode ser maior que o valor'
  // Os erros aparecem depois do primeiro toque em Agendar e somem conforme cada campo é resolvido
  const errors = tried ? missing : {}

  // Um valor escrito errado avisa já ao digitar
  const valueError = value.trim() ? missing.value : errors.value

  const formRef = useRef<HTMLDivElement>(null)
  /** Mostra os erros e leva até o primeiro campo que falta, na ordem da tela. */
  const showErrors = () => {
    flushSync(() => setTried(true))
    const fields = Array.from(formRef.current?.querySelectorAll<HTMLElement>('[data-field]') ?? [])
    const first = fields.find(el => missing[el.dataset.field as Field])
    focusField(first?.matches('input') ? first : first?.querySelector<HTMLElement>('input, button'))
  }

  const submit = async (force = false) => {
    setError('')
    setConflict(null)
    if (!client || !combined || !when || parsedValue === null || depositValue === null || Object.keys(missing).length) return showErrors()

    setSaving(true)
    try {
      const { result } = await saveAppointment(
        {
          clientId, clientName: fullName(client), serviceId: combined.serviceId, serviceName: combined.serviceName, services: combined.services,
          paymentMethodId, date: when, value: parsedValue, deposit: depositValue, duration: parsedDuration,
          notes: notes.trim() || null, status: finalStatus, packageId: serviceIds.length === 1 ? packageId : null,
        },
        { id: appointment?.id, force, intervalMinutes: ref.settings.intervalMinutes },
      )
      rememberRecentClient(clientId)
      if (result === 'queued') addToast('info', QUEUED_MESSAGE)
      else if (editing) addToast('success', 'Atendimento atualizado')
      else if (finalStatus === 'COMPLETED') addToast('success', 'Registrado como Feito, com a receita no Caixa')
      else if (finalStatus === 'NO_SHOW') addToast('success', 'Registrado como Faltou')
      else addToast('success', `Agendado: ${capitalize(longDay(when))}, ${formatTime(when)}`)
      onClose()
    } catch (err) {
      if (err instanceof ConflictError) setConflict({ apt: toView(err.conflict, ref), at: when.getTime() })
      else setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const submitLabel = editing
    ? (outside || taken ? 'Salvar mesmo assim' : 'Salvar alterações')
    : outside || taken
      ? 'Agendar mesmo assim'
      : `${isPast ? 'Registrar' : 'Agendar'}${parsedValue !== null && combined ? ` · ${formatCurrency(parsedValue)}` : ''}`

  const whenSection = (
    <Section title="Quando">
      <div className="flex flex-wrap gap-2">
        {dayChips.map(c => (
          <button
            key={c.value}
            type="button"
            className="chip"
            aria-pressed={!otherDay && day === c.value}
            onClick={() => { setOtherDay(false); setDay(c.value) }}
          >
            {c.label}
          </button>
        ))}
        <button type="button" className="chip" aria-pressed={otherDay} onClick={() => setOtherDay(true)}>Outro dia</button>
      </div>
      {otherDay && (
        <input type="date" className="input" value={day} onChange={e => setDay(e.target.value)} aria-label="Dia" {...fieldProps('day', errors.day)} />
      )}
      <FieldError id="booking-day">{errors.day}</FieldError>
      {dayDate && <p className="text-[15px] text-muted">{capitalize(longDay(dayDate))}</p>}

      <div ref={slotsRef} className="scroll-x -mx-5 px-5 py-0.5">
        {dayApts.loading && <span className="text-[15px] text-muted py-3">Vendo horários livres…</span>}
        {!dayApts.loading && dayDate && slots.length === 0 && (
          <span className="text-[15px] text-muted py-3">{hours.days[dayDate.getDay()] ? 'Nenhum horário livre no expediente.' : 'Dia de folga.'}</span>
        )}
        {slots.map(s => {
          const label = toTimeInput(s)
          return (
            <button key={label} data-time={label} type="button" className="chip shrink-0 num" aria-pressed={time === label} onClick={() => setTime(label)}>
              {label}
            </button>
          )
        })}
      </div>
      <div className="flex items-center gap-3">
        <label htmlFor="booking-time" className="text-[15px] text-muted shrink-0">Outro horário</label>
        <input id="booking-time" type="time" className="input w-36 num" value={time} onChange={e => setTime(e.target.value)} {...fieldProps('time', errors.time)} />
      </div>
      <FieldError id="booking-time">{errors.time}</FieldError>
      {when && taken && (
        <p className="flex gap-2 rounded-2xl bg-goldbg text-goldink p-3 text-[15px]" role="status">
          <AlertTriangle size={20} className="shrink-0" />
          <span>
            <strong>{when < taken.date ? `Não cabe às ${formatTime(when)} neste dia.` : `${formatTime(when)} está ocupado neste dia.`}</strong>{' '}
            {toView(taken, ref).clientLabel} já está das {formatTime(taken.date)} às {formatTime(endOf(taken, ref.settings.intervalMinutes))}.
          </span>
        </p>
      )}
      {outside && (
        <p className="flex gap-2 rounded-2xl bg-goldbg text-goldink p-3 text-[15px]" role="status">
          <AlertTriangle size={20} className="shrink-0" />
          <span>{warningText(outside)}</span>
        </p>
      )}
    </Section>
  )

  return (
    <Sheet
      open
      onClose={onClose}
      dirty={dirty}
      title={focus === 'date' ? 'Remarcar' : editing ? 'Editar atendimento' : 'Novo agendamento'}
      subtitle={focus === 'date' && appointment ? `${appointment.clientLabel} · ${appointment.serviceLabel}` : undefined}
      footer={
        <div className="space-y-3">
          {lateConflict && (
            <div className="rounded-2xl bg-goldbg text-goldink p-3 text-[15px] space-y-2" role="alert">
              <p className="flex gap-2">
                <AlertTriangle size={20} className="shrink-0" />
                <span>
                  {lateConflict.clientLabel} já está das {formatTime(lateConflict.date)} às {formatTime(endOf(lateConflict, ref.settings.intervalMinutes))}.
                </span>
              </p>
              <div className="flex gap-2">
                <button type="button" className="btn-ghost flex-1" onClick={() => setConflict(null)}>Trocar horário</button>
                <button type="button" className="btn-outline flex-1" onClick={() => submit(true)} disabled={saving}>Agendar mesmo assim</button>
              </div>
            </div>
          )}
          {error && <p className="text-[15px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
          <button type="button" aria-busy={saving} className="btn-primary w-full" onClick={() => submit(!!taken)} disabled={saving}>
            {saving ? 'Salvando…' : submitLabel}
          </button>
        </div>
      }
    >
      <div ref={formRef} className="space-y-6 pt-1">
        {focus === 'date' && whenSection}

        <Section title="Cliente" field="client" error={errors.client}>
          {client ? (
            <div className="flex items-center gap-3 rounded-2xl border border-line p-3">
              <Avatar name={fullName(client)} size={44} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold break-words">{fullName(client)}</p>
                <ClientContact client={client} className="text-[14px] text-muted" />
                {client.allergies && <p className="text-[14px] text-goldink font-semibold mt-0.5">Alergia: {client.allergies}</p>}
              </div>
              <button type="button" className="btn-ghost px-3" onClick={() => setClientId('')}>Trocar</button>
            </div>
          ) : (
            <ClientPicker onPick={setClientId} error={errors.client} />
          )}
        </Section>

        <Section title="Serviço" field="service" error={errors.service}>
          {creatingService ? (
            <QuickServiceForm
              onCancel={() => setCreatingService(false)}
              onCreated={service => { setCreatingService(false); pickService(service.id, service) }}
            />
          ) : services.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line p-4 space-y-3">
              <p className="text-[15px] text-muted">Você ainda não tem serviços. Crie o primeiro aqui mesmo: a cliente e o horário continuam escolhidos.</p>
              <button type="button" className="btn-soft w-full" onClick={() => setCreatingService(true)}><Plus size={20} aria-hidden /> Novo serviço</button>
            </div>
          ) : (
            <div className="rounded-2xl border border-line overflow-hidden divide-y divide-line">
              {services.map(s => {
                const picked = serviceIds.includes(s.id)
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={cn('flex items-center gap-3 w-full min-h-[52px] px-4 py-2.5 text-left font-semibold transition-colors',
                      picked ? 'bg-brand text-onbrand' : 'hover:bg-ink/[.03] active:bg-ink/[.06]')}
                    aria-pressed={picked}
                    onClick={() => pickService(s.id)}
                  >
                    <span className="flex-1 min-w-0 leading-snug line-clamp-2 break-words">{s.name}</span>
                    <span className="shrink-0 num">{formatCurrency(s.price)}</span>
                  </button>
                )
              })}
            </div>
          )}
          {services.length > 0 && !creatingService && (
            <button type="button" className="inline-flex items-center gap-1.5 min-h-11 text-[15px] font-semibold text-brand" onClick={() => setCreatingService(true)}>
              <Plus size={18} aria-hidden /> Novo serviço
            </button>
          )}
          {services.length > 1 && (
            <p className="text-[14px] text-muted">
              {combined && serviceIds.length > 1
                ? `${serviceIds.length} serviços · ${formatCurrency(combined.price)}${combined.duration ? ` · ${formatDuration(combined.duration)}` : ''}`
                : 'Dá para escolher mais de um.'}
            </p>
          )}
        </Section>

        {packageOptions.length > 0 && (
          <Section title="Pacote">
            <div className="flex flex-wrap gap-2">
              {packageOptions.map(({ pkg, progress }) => (
                <button key={pkg.id} type="button" className="chip" aria-pressed={packageId === pkg.id} onClick={() => choosePackage(packageId === pkg.id ? null : pkg.id)}>
                  Usar o pacote · {progress.done + progress.booked + 1}ª de {pkg.total}
                </button>
              ))}
            </div>
            <p className="text-[14px] text-muted">
              {packageId ? 'Já foi pago na venda do pacote: o atendimento sai com valor zero.' : 'A cliente tem pacote deste serviço.'}
            </p>
          </Section>
        )}

        {focus !== 'date' && whenSection}

        <Section title="Valor">
          <div className="relative w-44">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted">R$</span>
            <input
              className="input pl-11 num"
              inputMode="decimal"
              value={value}
              onChange={e => { setValue(e.target.value); setValueEdited(true) }}
              placeholder="0"
              aria-label="Valor em reais"
              {...fieldProps('value', valueError)}
            />
          </div>
          <FieldError id="booking-value">{valueError}</FieldError>
        </Section>

        <Section title="Duração">
          <div className="flex items-center gap-3">
            <input
              className="input w-28 num"
              inputMode="numeric"
              value={duration}
              onChange={e => { setDuration(e.target.value.replace(/\D/g, '').slice(0, 3)); setDurationEdited(true) }}
              placeholder={String(ref.settings.intervalMinutes || '')}
              aria-label="Duração em minutos"
              {...fieldProps('duration', errors.duration)}
            />
            <span className="text-[15px] text-muted">
              {parsedDuration ? `min · ${formatDuration(parsedDuration)}` : `min · sem duração, vale o intervalo de Ajustes`}
            </span>
          </div>
          <FieldError id="booking-duration">{errors.duration}</FieldError>
        </Section>

        <Section title="Pagamento">
          <div className="flex flex-wrap gap-2">
            {methods.map(p => (
              <button key={p.id} type="button" className="chip" aria-pressed={paymentMethodId === p.id} onClick={() => setPaymentMethodId(p.id)}>
                {p.name}
              </button>
            ))}
            <button type="button" className="chip" aria-pressed={paymentMethodId === null} onClick={() => setPaymentMethodId(null)}>Depois</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="chip" aria-pressed={hasDeposit} onClick={() => setHasDeposit(v => !v)}>
              Sinal já pago
            </button>
            {hasDeposit && (
              <div className="relative w-36">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted">R$</span>
                <input className="input pl-11 num" inputMode="decimal" value={deposit} onChange={e => setDeposit(e.target.value)} placeholder="0" aria-label="Valor do sinal" autoFocus={!editing} {...fieldProps('deposit', errors.deposit)} />
              </div>
            )}
          </div>
          <FieldError id="booking-deposit">{errors.deposit}</FieldError>
          {hasDeposit && parsedValue !== null && parseMoney(deposit) !== null && (
            <p className="text-[14px] text-muted">Falta receber {formatCurrency(Math.max(0, parsedValue - (parseMoney(deposit) ?? 0)))} no dia.</p>
          )}
        </Section>

        {editing ? (
          <Section title="Situação">
            <div className="flex flex-wrap gap-2">
              {ALL_STATUSES.map(s => (
                <button key={s} type="button" className="chip" aria-pressed={status === s} onClick={() => setStatus(s)}>{STATUS_LABEL[s]}</button>
              ))}
            </div>
          </Section>
        ) : isPast && (
          <Section title="Já aconteceu: como foi?">
            <div className="flex gap-2">
              <button type="button" className="chip" aria-pressed={pastOutcome === 'COMPLETED'} onClick={() => setPastOutcome('COMPLETED')}>Feito</button>
              <button type="button" className="chip" aria-pressed={pastOutcome === 'NO_SHOW'} onClick={() => setPastOutcome('NO_SHOW')}>Faltou</button>
            </div>
            {pastOutcome === 'COMPLETED' && <p className="text-[14px] text-muted">A receita entra no Caixa na data do atendimento.</p>}
          </Section>
        )}

        {showNotes ? (
          <Section title="Observação">
            <textarea className="input py-3 min-h-[96px]" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Ex.: chega 30 min antes" />
          </Section>
        ) : (
          <button type="button" className="btn-ghost -ml-3 text-brand" onClick={() => setShowNotes(true)}>
            <MessageSquarePlus size={20} /> Adicionar observação
          </button>
        )}
      </div>
    </Sheet>
  )
}
