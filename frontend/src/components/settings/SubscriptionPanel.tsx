'use client'

import { useCallback, useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { useToast } from '@/app/providers'
import SupportWhatsApp from '@/components/layout/SupportWhatsApp'
import Sheet from '@/components/ui/Sheet'
import { ErrorState, Loading } from '@/components/ui/bits'
import { cancelPlan, loadPlan, subscribe, type BillingPlan, type PayWith } from '@/lib/billing'
import { PLATFORM_NAME } from '@/lib/brand'
import { errorMessage } from '@/lib/firestore'
import { useRefData } from '@/lib/refdata'
import { useTrial } from '@/lib/trial'
import { hasSite, TERMS_URL } from '@/lib/site'
import { cn, formatCurrency } from '@/lib/utils'
import {
  accessLabel, brazilDay, CANCEL_NOTE_MAX, CANCEL_REASONS, cleanDocument, dayText, firstDueDay, planPrice, PLANS, type CancelReason, type PlanId,
} from '@/lib/domain/subscription'

const PLAN_IDS = Object.keys(PLANS) as PlanId[]
const CANCEL_REASON_IDS = Object.keys(CANCEL_REASONS) as CancelReason[]
const PERIOD: Record<PlanId, string> = { mensal: 'por mês', anual: 'por ano' }
const PAY_WITH: { id: PayWith; label: string; hint: string }[] = [
  { id: 'pix', label: 'Pix', hint: 'O app avisa quando estiver perto de vencer, e você paga cada cobrança pelo Pix.' },
  { id: 'cartao', label: 'Cartão de crédito', hint: 'Renova sozinho. O número do cartão você digita só na página do Asaas, e não fica no app.' },
]
const RETRY = 'A cobrança não respondeu. Tente de novo daqui a pouco.'

const TermsLink = () => (
  <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" className="underline">termos de uso</a>
)

function PlanForm({ current, onDone, onBack }: { current: BillingPlan | null; onDone: () => Promise<void>; onBack: () => void }) {
  const { paidUntil, monthlyPrice } = useRefData().subscription
  const [plan, setPlan] = useState<PlanId>(current && planPrice(current.plano, monthlyPrice) !== null ? current.plano : 'mensal')
  const [payWith, setPayWith] = useState<PayWith>(current?.forma ?? 'pix')
  const [payer, setPayer] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const now = new Date()
  const due = firstDueDay(paidUntil ?? now, now)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const documento = cleanDocument(payer)
    if (!documento) return setError('Confira o CPF ou o CNPJ.')
    setError('')
    setBusy(true)
    try {
      await subscribe({ plano: plan, forma: payWith, documento })
      await onDone()
    } catch (err) {
      setError(errorMessage(err, RETRY))
      setBusy(false)
    }
  }

  return (
    <form className="card p-4 sm:p-5 space-y-5" onSubmit={submit}>
      <div role="group" aria-labelledby="plan-label">
        <p id="plan-label" className="label">Plano</p>
        <div className="space-y-2">
          {PLAN_IDS.map(id => {
            const price = planPrice(id, monthlyPrice)
            if (price === null) return null
            const months = PLANS[id].months
            return (
              <button
                key={id}
                type="button"
                aria-pressed={plan === id}
                onClick={() => setPlan(id)}
                className={cn('w-full rounded-2xl border px-4 py-3 text-left transition', plan === id ? 'border-brand ring-2 ring-brand/30 bg-soft/50' : 'border-line hover:bg-ink/[.03]')}
              >
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-semibold">{PLANS[id].label}</span>
                  <span className="num"><b>{formatCurrency(price)}</b> {PERIOD[id]}</span>
                </span>
                {months > 1 && (
                  <span className="block text-[14px] text-muted">
                    Uma cobrança só. Dá {formatCurrency(price / months)} por mês: {formatCurrency(PLANS.mensal.price * months - price)} a menos no ano.
                  </span>
                )}
                {monthlyPrice !== null && <span className="block text-[14px] text-muted">Preço combinado com o suporte.</span>}
              </button>
            )
          })}
        </div>
      </div>

      <div role="group" aria-labelledby="pay-label">
        <p id="pay-label" className="label">Forma de pagamento</p>
        <div className="flex flex-wrap gap-2">
          {PAY_WITH.map(p => (
            <button key={p.id} type="button" className="chip" aria-pressed={payWith === p.id} onClick={() => setPayWith(p.id)}>{p.label}</button>
          ))}
        </div>
        <p className="hint">{PAY_WITH.find(p => p.id === payWith)?.hint}</p>
      </div>

      <div>
        <label className="label" htmlFor="payer-document">CPF ou CNPJ de quem paga</label>
        <input
          id="payer-document"
          className="input num"
          value={payer}
          onChange={e => setPayer(e.target.value)}
          maxLength={20}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
        />
        <p className="hint">Usado só para gerar a cobrança no Asaas. Não fica guardado no {PLATFORM_NAME}.</p>
      </div>

      <div>
        {error && <p role="alert" className="mb-2 text-[15px] text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex gap-2">
          {current && <button type="button" className="btn-soft flex-1" disabled={busy} onClick={onBack}>Voltar</button>}
          <button type="submit" aria-busy={!!busy} className="btn-primary flex-1" disabled={busy}>{busy ? 'Preparando…' : 'Continuar'}</button>
        </div>
        <p className="hint">
          {due > brazilDay(now) ? `A primeira cobrança vence em ${dayText(due)}. Pagando antes, você não perde nenhum dia.` : 'A primeira cobrança vence hoje.'}
          {current && ' A assinatura atual é trocada por esta.'}
        </p>
        {hasSite && (
          <p className="hint">
            Se desistir em até 7 dias depois do primeiro pagamento, devolvemos tudo. Ao continuar, você aceita os <TermsLink />.
          </p>
        )}
      </div>
    </form>
  )
}

function CurrentPlan({ plan, onChange, onCancel }: { plan: BillingPlan; onChange: () => void; onCancel: () => void }) {
  const { autoRenew } = useRefData().subscription
  const { cobranca } = plan
  // Com o cartão salvo, a próxima cobrança sai sozinha. Se já venceu, é porque o cartão falhou
  const automatic = autoRenew && cobranca !== null && cobranca.vence >= brazilDay(new Date())
  return (
    <section className="card p-4 sm:p-5 space-y-4">
      <div>
        <h2 className="font-semibold text-[17px]">Assinatura {PLANS[plan.plano].label.toLowerCase()}</h2>
        <p className="text-[15px] text-muted num">{formatCurrency(plan.valor)} {PERIOD[plan.plano]}, {plan.forma === 'pix' ? 'no Pix' : 'no cartão de crédito'}</p>
      </div>
      {!cobranca ? <p className="text-[15px]">Nenhuma cobrança em aberto.</p> : automatic ? (
        <p className="text-[15px]">A próxima cobrança no cartão é em {dayText(cobranca.vence)}. Não precisa fazer nada.</p>
      ) : (
        <div>
          {cobranca.recusado ? (
            <div role="alert" className="mb-3 rounded-2xl bg-goldbg text-goldink px-4 py-3">
              <p className="font-semibold">O cartão não passou</p>
              <p className="text-[15px]">
                A cobrança com vencimento em <b>{dayText(cobranca.vence)}</b> não foi paga. Pague pela página do Asaas, com o mesmo cartão ou com outro.
              </p>
            </div>
          ) : (
            <p className="text-[15px] mb-3">Cobrança em aberto, com vencimento em <b>{dayText(cobranca.vence)}</b>.</p>
          )}
          <a href={cobranca.link} target="_blank" rel="noopener noreferrer" className="btn-primary w-full">
            {plan.forma === 'pix' ? 'Pagar com Pix' : cobranca.recusado ? 'Pagar com outro cartão' : 'Pagar com cartão'} <ExternalLink size={18} aria-hidden />
          </a>
          <p className="hint">
            Abre a página do Asaas, a empresa que recebe os pagamentos. Depois de pagar, volte aqui: a data muda sozinha em alguns minutos.
          </p>
        </div>
      )}
      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <button type="button" className="btn-soft" onClick={onChange}>Trocar plano ou pagamento</button>
        <button type="button" className="btn-danger" onClick={onCancel}>Cancelar assinatura</button>
      </div>
    </section>
  )
}

function CancelSheet({ plan, onDone, onClose, onChangePlan }: { plan: BillingPlan; onDone: () => void; onClose: () => void; onChangePlan: () => void }) {
  const { paidUntil, monthlyPrice } = useRefData().subscription
  const [reason, setReason] = useState<CancelReason | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const annual = planPrice('anual', monthlyPrice)
  const offerAnnual = reason === 'preco' && plan.plano === 'mensal' && annual !== null
  const confirm = async () => {
    setError('')
    setBusy(true)
    try {
      await cancelPlan({ ...(reason && { motivo: reason }), ...(note.trim() && { comentario: note.trim() }) })
      onDone()
    } catch (err) {
      setError(errorMessage(err, RETRY))
      setBusy(false)
    }
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title="Cancelar a assinatura?"
      footer={(
        <div className="flex gap-2">
          <button type="button" className="btn-soft flex-1" disabled={busy} onClick={onClose}>Manter</button>
          <button type="button" aria-busy={!!busy} className="btn-danger flex-1" disabled={busy} onClick={confirm}>{busy ? 'Cancelando…' : 'Cancelar assinatura'}</button>
        </div>
      )}
    >
      <p>
        Nenhuma cobrança nova é feita.
        {paidUntil && paidUntil > new Date() && ` O acesso continua até ${paidUntil.toLocaleDateString('pt-BR')}.`}
      </p>
      <p className="mt-2 text-muted text-[15px]">Depois do vencimento, a conta fica só para consulta, e os dados continuam guardados por 12 meses. Dá para assinar de novo quando quiser.</p>

      <div role="group" aria-labelledby="cancel-reason-label" className="mt-4">
        <p id="cancel-reason-label" className="label">Por que você quer cancelar? <span className="font-normal text-muted">(opcional)</span></p>
        <div className="flex flex-wrap gap-2">
          {CANCEL_REASON_IDS.map(id => (
            <button key={id} type="button" className="chip" aria-pressed={reason === id} onClick={() => setReason(reason === id ? null : id)}>{CANCEL_REASONS[id]}</button>
          ))}
        </div>
      </div>

      {reason && (
        <div className="mt-3 rounded-2xl bg-soft/60 px-4 py-3 space-y-2">
          {offerAnnual ? (
            <>
              <p className="text-[15px]">
                No plano anual, sai {formatCurrency(annual / PLANS.anual.months)} por mês, {formatCurrency(PLANS.mensal.price * PLANS.anual.months - annual)} a menos no ano.
              </p>
              <button type="button" className="btn-soft w-full" disabled={busy} onClick={onChangePlan}>Ver o plano anual</button>
            </>
          ) : (
            <p className="text-[15px]">
              {reason === 'falta' || reason === 'pouco-uso' ? 'Conte para o suporte o que faltou. Isso ajuda a melhorar o app.' : 'Se quiser, fale com o suporte antes de sair. Às vezes dá para resolver.'}
            </p>
          )}
          <SupportWhatsApp className="btn-ghost w-full" label="Falar com o suporte" message={`Oi! Estou pensando em cancelar a minha assinatura do ${PLATFORM_NAME}.`} />
        </div>
      )}

      <div className="mt-3">
        <label className="label" htmlFor="cancel-note">Quer contar mais? <span className="font-normal text-muted">(opcional)</span></label>
        <textarea id="cancel-note" className="input py-3 min-h-[80px]" value={note} maxLength={CANCEL_NOTE_MAX} onChange={e => setNote(e.target.value)} rows={2} />
      </div>

      {hasSite && <p className="mt-3 text-muted text-[15px]">Para pedir a devolução de um pagamento, veja como nos <TermsLink />. Com a devolução, a conta fica só para consulta na hora.</p>}
      {error && <p role="alert" className="mt-3 text-[15px] text-red-600 dark:text-red-400">{error}</p>}
    </Sheet>
  )
}

/** Ajustes › Assinatura: situação do acesso, escolha do plano, pagamento e cancelamento. */
export default function SubscriptionPanel() {
  const { paidUntil, autoRenew } = useRefData().subscription
  const trial = useTrial(paidUntil)
  const { addToast } = useToast()
  /** undefined: ainda não respondeu; null: sem assinatura */
  const [plan, setPlan] = useState<BillingPlan | null>()
  const [error, setError] = useState('')
  const [view, setView] = useState<'plan' | 'change' | 'cancel'>('plan')

  const load = useCallback(async () => {
    setError('')
    try {
      setPlan(await loadPlan())
    } catch (err) {
      setError(errorMessage(err, RETRY))
    }
  }, [])

  // Busca de novo quando o pagamento muda o vencimento, e quando a pessoa volta da página do Asaas
  const due = paidUntil?.getTime()
  useEffect(() => {
    load()
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load, due])

  return (
    <div className="space-y-4">
      <section className="card p-4 sm:p-5">
        <p className="eyebrow">Situação</p>
        <p className="font-display font-semibold text-[22px] leading-tight mt-1">{accessLabel(paidUntil, new Date(), trial)}</p>
        {trial && <p className="text-[15px] text-muted mt-1">Tudo liberado até o fim do teste. Assine quando quiser: a primeira cobrança vence no fim do teste, e você não perde nenhum dia.</p>}
        {autoRenew && paidUntil && paidUntil > new Date() && <p className="text-[15px] text-muted mt-1">Renova sozinho no cartão.</p>}
      </section>

      {plan === undefined
        ? error ? <ErrorState message={error} onRetry={load} /> : <Loading label="Buscando a assinatura…" />
        : plan && view !== 'change'
          ? <CurrentPlan plan={plan} onChange={() => setView('change')} onCancel={() => setView('cancel')} />
          : <PlanForm current={plan} onBack={() => setView('plan')} onDone={async () => { await load(); setView('plan') }} />}

      {view === 'cancel' && plan && (
        <CancelSheet
          plan={plan}
          onChangePlan={() => setView('change')}
          onClose={() => setView('plan')}
          onDone={() => { setPlan(null); setView('plan'); addToast('success', 'Assinatura cancelada') }}
        />
      )}

      <SupportWhatsApp className="btn-ghost w-full" label="Falar com o suporte" message={`Oi! Tenho uma dúvida sobre a minha assinatura do ${PLATFORM_NAME}.`} />
    </div>
  )
}
