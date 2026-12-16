/** Conversa com o servidor de cobrança (pasta cobranca/). O pagamento acontece na página do Asaas. */
import { auth } from './firebase'
import type { PlanId } from './domain/subscription'

const BILLING_URL = (process.env.NEXT_PUBLIC_BILLING_URL ?? '').trim().replace(/\/+$/, '')

/** Sem o endereço do servidor, a tela de assinatura não aparece, e o suporte cuida dos vencimentos. */
export const hasBilling = BILLING_URL !== ''

export type PayWith = 'pix' | 'cartao'

/** Assinatura ativa no Asaas. */
export interface BillingPlan {
  plano: PlanId
  forma: PayWith
  valor: number
  /** Cobrança ainda não paga: dia do vencimento ("2027-01-10") e página de pagamento */
  cobranca: { vence: string; link: string } | null
}

async function call<T>(method: 'GET' | 'POST' | 'DELETE', body?: object): Promise<T> {
  const token = await auth.currentUser?.getIdToken()
  const response = await fetch(`${BILLING_URL}/assinatura`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
  }).catch(() => { throw new Error('Sem resposta da cobrança. Verifique a internet e tente de novo.') })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new Error(data?.erro ?? 'A cobrança não respondeu. Tente de novo daqui a pouco.')
  return data
}

export const loadPlan = async () => (await call<{ assinatura: BillingPlan | null }>('GET')).assinatura

/** Assina ou troca de plano. O preço quem decide é o servidor. */
export const subscribe = (order: { plano: PlanId; forma: PayWith; documento: string }) => call<{ link: string }>('POST', order)

export const cancelPlan = () => call<object>('DELETE')
