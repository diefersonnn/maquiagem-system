'use client'

import { useMemo, useState } from 'react'
import { Copy, HandCoins } from 'lucide-react'
import type { AppointmentView } from '@/types'
import Sheet from '@/components/ui/Sheet'
import MessageButton from '@/components/clients/MessageButton'
import { useToast } from '@/app/providers'
import { setAppointmentDeposit } from '@/lib/firestore'
import { syncFromView, useRefData } from '@/lib/refdata'
import { useWrite } from '@/lib/useWrite'
import { formatCurrency, formatTime } from '@/lib/utils'
import { whenLabel } from '@/lib/domain/messages'
import { moneyInput, parseMoney } from '@/lib/domain/money'
import { depositMessage, pixPayload, suggestedDeposit } from '@/lib/domain/pix'

/** Pede o sinal: monta o Pix copia e cola com o valor, manda pelo WhatsApp e registra quando chega. */
export default function PixDepositSheet({ apt, now, onClose }: { apt: AppointmentView; now: Date; onClose: () => void }) {
  const { settings } = useRefData()
  const { addToast } = useToast()
  const { busy, run } = useWrite()
  const [value, setValue] = useState(moneyInput(suggestedDeposit(apt.value)))
  const amount = parseMoney(value)
  const valid = amount !== null && amount > 0 && amount <= apt.value
  const pix = settings.pix

  const code = useMemo(
    () => (pix && valid ? pixPayload({ key: pix.key, name: pix.name, city: pix.city, amount, txid: `SINAL${apt.id.slice(0, 12)}` }) : ''),
    [pix, valid, amount, apt.id],
  )
  const message = apt.client && code
    ? depositMessage({
      firstName: apt.client.firstName, serviceName: apt.serviceLabel, when: whenLabel(apt.date, now),
      time: formatTime(apt.date), amount: formatCurrency(amount as number), code,
    })
    : undefined

  const copy = () => navigator.clipboard?.writeText(code).then(
    () => addToast('info', 'Código Pix copiado.'),
    () => addToast('warning', 'Não foi possível copiar. Mande pelo WhatsApp.'),
  )

  const received = async () => {
    const ok = await run('deposit', () => setAppointmentDeposit(syncFromView(apt), amount as number), `Sinal de ${formatCurrency(amount as number)} no Caixa`)
    if (ok) onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Pedir sinal por Pix"
      subtitle={`${apt.clientLabel} · ${formatCurrency(apt.value)}`}
      footer={(
        <button type="button" className="btn-primary w-full" aria-busy={busy === 'deposit'} disabled={!valid || !!busy} onClick={received}>
          <HandCoins size={20} /> {busy === 'deposit' ? 'Salvando…' : 'Recebi o sinal'}
        </button>
      )}
    >
      <div className="grid gap-4">
        <div>
          <label htmlFor="pix-deposit" className="font-semibold">Valor do sinal</label>
          <input
            id="pix-deposit"
            className="input mt-1 num"
            inputMode="decimal"
            value={value}
            onChange={e => setValue(e.target.value)}
            aria-invalid={!valid}
            aria-describedby="pix-deposit-info"
          />
          <p id="pix-deposit-info" className={`text-[14px] mt-1 ${valid ? 'text-muted' : 'text-red-600 dark:text-red-400'}`}>
            {valid ? `Falta ${formatCurrency(apt.value - (amount as number))} no dia.` : `Use um valor de até ${formatCurrency(apt.value)}.`}
          </p>
        </div>
        {message && (
          <div className="rounded-2xl bg-soft px-3 py-2 text-[15px] space-y-2">
            <p className="break-words">{message.slice(0, message.length - code.length).trim()}</p>
            <p className="break-all text-[14px] text-muted">{code}</p>
          </div>
        )}
        <div className="grid gap-2">
          <MessageButton client={apt.client} message={message} variant="outline" label="Mandar no WhatsApp" />
          <button type="button" className="btn-soft" disabled={!code} onClick={copy}>
            <Copy size={20} /> Copiar só o código
          </button>
        </div>
        <p className="text-[14px] text-muted">Confira no app do banco se o Pix caiu antes de tocar em Recebi o sinal.</p>
      </div>
    </Sheet>
  )
}
