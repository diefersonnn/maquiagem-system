/** Conversa com o servidor de cobrança (pasta cobranca/). O pagamento acontece na página do Asaas. */
import type { CancelReason, PlanId } from './domain/subscription'
import { callServer, serverUrl } from './server'

const BILLING_URL = serverUrl(process.env.NEXT_PUBLIC_BILLING_URL)

/** Sem o endereço do servidor, a tela de assinatura não aparece, e o suporte cuida dos vencimentos. */
export const hasBilling = BILLING_URL !== ''

export type PayWith = 'pix' | 'cartao'

/** Assinatura ativa no Asaas. */
export interface BillingPlan {
  plano: PlanId
  forma: PayWith
  valor: number
  /** Cobrança ainda não paga: dia do vencimento ("2027-01-10"), página de pagamento e se o cartão salvo foi recusado */
  cobranca: { vence: string; link: string; recusado?: boolean } | null
}

const PLAN_URL = `${BILLING_URL}/assinatura`

export const loadPlan = async () => (await callServer<{ assinatura: BillingPlan | null }>(PLAN_URL, 'GET')).assinatura

/** Assina ou troca de plano. O preço quem decide é o servidor. */
export const subscribe = (order: { plano: PlanId; forma: PayWith; documento: string }) => callServer<{ link: string }>(PLAN_URL, 'POST', order)

/** Cancela. O motivo e o comentário são opcionais e vão para o dono do app. */
export const cancelPlan = (why: { motivo?: CancelReason; comentario?: string } = {}) => callServer<object>(PLAN_URL, 'DELETE', why)
