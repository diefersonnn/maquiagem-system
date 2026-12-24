'use client'

import { useMemo, useState } from 'react'
import { Package as PackageIcon, Plus, Trash2 } from 'lucide-react'
import type { Appointment, Client, Package } from '@/types'
import Sheet, { useChanged } from '@/components/ui/Sheet'
import { SectionTitle } from '@/components/ui/bits'
import { HoldButton } from '@/components/ui/HoldButton'
import { useClientPackages } from '@/lib/live'
import { useRefData } from '@/lib/refdata'
import { deletePackage, savePackage } from '@/lib/firestore'
import { useWrite } from '@/lib/useWrite'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import { fullName } from '@/lib/domain/clients'
import { atNoon, parseDateInput, toDateInput } from '@/lib/domain/dates'
import { moneyInput, parseMoney } from '@/lib/domain/money'
import { PACKAGE_MAX_SESSIONS, packageProgress, progressLabel, validSessions } from '@/lib/domain/packages'

const SESSION_CHIPS = [4, 5, 8, 10]

function SellSheet({ client, onClose }: { client: Client; onClose: () => void }) {
  const ref = useRefData()
  const { busy, run } = useWrite()
  const [serviceId, setServiceId] = useState('')
  const [sessions, setSessions] = useState('10')
  const [price, setPrice] = useState('')
  const [priceEdited, setPriceEdited] = useState(false)
  const [paymentMethodId, setPaymentMethodId] = useState<string | null>(null)
  const [hasExpiry, setHasExpiry] = useState(false)
  const [expires, setExpires] = useState(() => {
    const d = new Date()
    d.setMonth(d.getMonth() + 6)
    return toDateInput(d)
  })
  const [tried, setTried] = useState(false)
  const dirty = useChanged([serviceId, sessions, price, paymentMethodId, hasExpiry, expires])

  const service = ref.servicesById.get(serviceId) ?? null
  const total = Number(sessions)
  const parsedPrice = parseMoney(price)
  const expiry = hasExpiry ? parseDateInput(expires) : null
  const today = new Date()
  const errors = {
    service: !service ? 'Escolha o serviço do pacote' : '',
    sessions: !validSessions(total) ? `De 1 a ${PACKAGE_MAX_SESSIONS} sessões` : '',
    price: parsedPrice === null ? 'Informe o valor do pacote (pode ser 0)' : '',
    expires: hasExpiry && (!expiry || expiry.getTime() < atNoon(today).getTime()) ? 'A validade precisa ser uma data a partir de hoje' : '',
  }
  const shown = tried ? errors : { service: '', sessions: '', price: price.trim() ? errors.price : '', expires: '' }

  const fillPrice = (id: string, n: number) => {
    const s = ref.servicesById.get(id)
    if (!priceEdited && s && validSessions(n)) setPrice(moneyInput(s.price * n))
  }

  const sell = async () => {
    setTried(true)
    if (Object.values(errors).some(Boolean) || !service || parsedPrice === null) return
    const ok = await run('sell', () => savePackage({
      clientId: client.id, clientName: fullName(client), serviceId: service.id, serviceName: service.name,
      total, price: parsedPrice, paymentMethodId, soldAt: today, expiresAt: expiry ? new Date(`${expires}T23:59:59`) : null, notes: null,
    }), parsedPrice > 0 ? `Pacote vendido: ${formatCurrency(parsedPrice)} no Caixa` : 'Pacote registrado')
    if (ok) onClose()
  }

  return (
    <Sheet
      open
      dirty={dirty}
      onClose={onClose}
      title="Vender pacote"
      subtitle={fullName(client)}
      footer={(
        <button type="button" className="btn-primary w-full" aria-busy={busy === 'sell'} disabled={!!busy} onClick={sell}>
          {busy === 'sell' ? 'Salvando…' : `Vender${parsedPrice !== null && service ? ` · ${formatCurrency(parsedPrice)}` : ''}`}
        </button>
      )}
    >
      <div className="grid gap-5">
        <fieldset>
          <legend className="font-semibold mb-2">Serviço</legend>
          <div className="flex flex-wrap gap-2">
            {ref.activeServices.map(s => (
              <button key={s.id} type="button" className="chip" aria-pressed={serviceId === s.id} onClick={() => { setServiceId(s.id); fillPrice(s.id, total) }}>
                {s.name}
              </button>
            ))}
          </div>
          {ref.activeServices.length === 0 && <p className="text-[15px] text-muted">Cadastre o serviço em Ajustes › Serviços.</p>}
          {shown.service && <p className="text-[14px] text-red-600 dark:text-red-400 mt-1">{shown.service}</p>}
        </fieldset>

        <fieldset>
          <legend className="font-semibold mb-2">Sessões</legend>
          <div className="flex flex-wrap gap-2 items-center">
            {SESSION_CHIPS.map(n => (
              <button key={n} type="button" className="chip" aria-pressed={total === n} onClick={() => { setSessions(String(n)); fillPrice(serviceId, n) }}>{n}</button>
            ))}
            <input
              className="input w-20 num text-center"
              type="number"
              inputMode="numeric"
              min={1}
              max={PACKAGE_MAX_SESSIONS}
              aria-label="Número de sessões"
              value={sessions}
              onChange={e => { setSessions(e.target.value); fillPrice(serviceId, Number(e.target.value)) }}
              aria-invalid={!!shown.sessions}
            />
          </div>
          {shown.sessions && <p className="text-[14px] text-red-600 dark:text-red-400 mt-1">{shown.sessions}</p>}
        </fieldset>

        <div>
          <label htmlFor="package-price" className="font-semibold">Valor do pacote</label>
          <div className="relative mt-1">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted">R$</span>
            <input
              id="package-price"
              className="input pl-11 num"
              inputMode="decimal"
              value={price}
              onChange={e => { setPrice(e.target.value); setPriceEdited(true) }}
              placeholder="0"
              aria-invalid={!!shown.price}
            />
          </div>
          {shown.price
            ? <p className="text-[14px] text-red-600 dark:text-red-400 mt-1">{shown.price}</p>
            : <p className="text-[14px] text-muted mt-1">Entra no Caixa hoje. As sessões do pacote saem com valor zero.</p>}
        </div>

        <fieldset>
          <legend className="font-semibold mb-2">Pagamento</legend>
          <div className="flex flex-wrap gap-2">
            {ref.activePaymentMethods.map(p => (
              <button key={p.id} type="button" className="chip" aria-pressed={paymentMethodId === p.id} onClick={() => setPaymentMethodId(id => (id === p.id ? null : p.id))}>
                {p.name}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <button type="button" className="chip" aria-pressed={hasExpiry} onClick={() => setHasExpiry(v => !v)}>Tem validade</button>
          {hasExpiry && (
            <>
              <label htmlFor="package-expires" className="sr-only">Válido até</label>
              <input id="package-expires" type="date" className="input mt-2" value={expires} onChange={e => setExpires(e.target.value)} aria-invalid={!!shown.expires} />
              {shown.expires && <p className="text-[14px] text-red-600 dark:text-red-400 mt-1">{shown.expires}</p>}
            </>
          )}
        </div>
      </div>
    </Sheet>
  )
}

function PackageRow({ pkg, appointments, now }: { pkg: Package; appointments: Appointment[]; now: Date }) {
  const { busy, run } = useWrite()
  const p = packageProgress(pkg, appointments, now)
  const used = appointments.some(a => a.packageId === pkg.id)
  const status = p.finished ? 'Concluído' : p.expired ? `Venceu em ${formatDate(pkg.expiresAt as Date)}` : p.ending ? `Faltam ${p.left}: ofereça a renovação` : null
  return (
    <div className="px-4 py-3 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold break-words">{pkg.total}x {pkg.serviceName}</p>
          <p className="text-[15px] text-muted">{progressLabel(pkg.total, p)}</p>
        </div>
        <span className="text-[15px] text-muted num shrink-0">{formatCurrency(pkg.price)}</span>
      </div>
      <div className="h-2 rounded-full bg-soft overflow-hidden" role="progressbar" aria-label={`${pkg.serviceName}: ${p.done} de ${pkg.total} sessões feitas`} aria-valuemin={0} aria-valuemax={pkg.total} aria-valuenow={p.done}>
        <div className="h-full bg-brand" style={{ width: `${(p.done / pkg.total) * 100}%` }} />
      </div>
      <p className={cn('text-[14px]', p.ending || p.expired ? 'text-goldink font-semibold' : 'text-muted')}>
        {status ?? `Vendido em ${formatDate(pkg.soldAt)}${pkg.expiresAt ? ` · vale até ${formatDate(pkg.expiresAt)}` : ''}`}
      </p>
      {!used && (
        <HoldButton
          className="btn-ghost text-[15px] min-h-10 px-2 -ml-2"
          disabled={!!busy}
          hint="Segure para apagar o pacote e a receita da venda."
          onConfirm={() => run('delete', () => deletePackage(pkg), 'Pacote apagado')}
        >
          <Trash2 size={17} /> Apagar pacote
        </HoldButton>
      )}
    </div>
  )
}

/** Perfil da cliente: pacotes vendidos, com "3 de 10" e o aviso quando está acabando. */
export default function ClientPackages({ client, appointments, now }: { client: Client; appointments: Appointment[] | undefined; now: Date }) {
  const { data } = useClientPackages(client.id)
  const [selling, setSelling] = useState(false)
  const list = useMemo(() => {
    const apts = appointments ?? []
    // Em andamento primeiro; concluídos e vencidos depois
    return [...(data ?? [])].sort((a, b) => {
      const pa = packageProgress(a, apts, now)
      const pb = packageProgress(b, apts, now)
      const rank = (p: typeof pa) => (p.finished || p.expired ? 1 : 0)
      return rank(pa) - rank(pb) || b.soldAt.getTime() - a.soldAt.getTime()
    })
  }, [data, appointments, now])

  return (
    <>
      <SectionTitle
        action={(
          <button type="button" className="text-brand font-semibold min-h-12 px-1 inline-flex items-center gap-1.5" onClick={() => setSelling(true)}>
            <Plus size={17} /> Vender
          </button>
        )}
      >
        Pacotes
      </SectionTitle>
      {list.length ? (
        <div className="card divide-y divide-line">
          {list.map(p => <PackageRow key={p.id} pkg={p} appointments={appointments ?? []} now={now} />)}
        </div>
      ) : (
        <p className="card p-4 text-[15px] text-muted flex items-center gap-3">
          <PackageIcon size={20} className="shrink-0" aria-hidden />
          Venda várias sessões de uma vez. O app conta as feitas e avisa quando estiver acabando.
        </p>
      )}
      {selling && <SellSheet client={client} onClose={() => setSelling(false)} />}
    </>
  )
}
