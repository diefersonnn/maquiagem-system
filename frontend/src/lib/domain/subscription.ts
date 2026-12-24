/**
 * Acesso por assinatura: regras puras, sem acesso ao banco.
 *
 * O campo pagoAte de users/{uid} guarda o fim do último dia pago. Sem ele, o acesso não vence.
 * Alguns dias depois do vencimento, a conta passa a só consultar: as regras do Firestore
 * recusam as gravações, e o app avisa antes de tentar.
 *
 * O servidor de cobrança (pasta cobranca/) também usa este arquivo: não importe nada aqui.
 */

/** Dias depois do vencimento em que ainda dá para gravar. As regras do Firestore têm o mesmo número. */
export const GRACE_DAYS = 5

/** Dias antes do vencimento em que o aviso aparece. */
export const NOTICE_DAYS = 5

/** Teste grátis: dias de acesso que a aprovação do cadastro já dá. */
export const TRIAL_DAYS = 14

/** No teste grátis, o aviso aparece antes: dias antes do fim. */
export const TRIAL_NOTICE_DAYS = 7

const DAY = 86_400_000

export const READ_ONLY_MESSAGE = 'O acesso venceu, e está só para consulta.'

/** O que users/{uid} guarda sobre a assinatura. */
export interface Subscription {
  /** Vencimento, ou null se o acesso não vence */
  paidUntil: Date | null
  /** Preço mensal combinado com o suporte, ou null para o preço normal */
  monthlyPrice: number | null
  /** O cartão está salvo no Asaas, e a próxima cobrança sai sozinha */
  autoRenew: boolean
}

/** Em dia, perto de vencer, vencido (ainda grava) ou só para consulta. */
export type AccessState = 'active' | 'ending' | 'late' | 'readOnly'

/** "Acesso até 10/01" vale até o último instante do dia 10. */
export function endOfPaidDay(day: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999)
}

/** Dias de calendário até o vencimento: 0 = vence hoje. */
function daysLeft(paidUntil: Date, now: Date): number {
  return Math.round((endOfPaidDay(paidUntil).getTime() - endOfPaidDay(now).getTime()) / DAY)
}

export function accessState(paidUntil: Date | null, now: Date): AccessState {
  if (!paidUntil) return 'active'
  if (now.getTime() >= paidUntil.getTime() + GRACE_DAYS * DAY) return 'readOnly'
  if (now > paidUntil) return 'late'
  return daysLeft(paidUntil, now) <= NOTICE_DAYS ? 'ending' : 'active'
}

const dateText = (date: Date) => date.toLocaleDateString('pt-BR')

export interface AccessNotice {
  state: Exclude<AccessState, 'active'>
  title: string
  text: string
}

/**
 * Teste grátis: a conta nunca teve o vencimento aumentado depois da aprovação. A aprovação dá 14
 * dias (com folga de 2 pela hora do aparelho); um pagamento ou o suporte sempre levam para além disso.
 */
export function isTrial(paidUntil: Date | null, approvedAt: Date | null): boolean {
  return !!paidUntil && !!approvedAt && paidUntil.getTime() <= approvedAt.getTime() + (TRIAL_DAYS + 2) * DAY
}

const whenText = (days: number) => (days <= 0 ? 'hoje' : days === 1 ? 'amanhã' : `em ${days} dias`)

/** Aviso do teste grátis: começa 7 dias antes do fim e diz que os dados ficam guardados. */
function trialNotice(paidUntil: Date, now: Date): AccessNotice | null {
  const state = accessState(paidUntil, now)
  const days = daysLeft(paidUntil, now)
  if (state === 'active' || state === 'ending') {
    if (days > TRIAL_NOTICE_DAYS) return null
    return {
      state: 'ending',
      title: `O teste grátis acaba ${whenText(days)}`,
      text: `Para continuar gravando depois de ${dateText(paidUntil)}, assine. Se já assinou, é só pagar a primeira cobrança até esse dia. Seus dados ficam guardados.`,
    }
  }
  if (state === 'late') {
    const lastDay = new Date(paidUntil.getTime() + GRACE_DAYS * DAY)
    return {
      state,
      title: 'O teste grátis acabou',
      text: `Acabou em ${dateText(paidUntil)}. Assine até ${dateText(lastDay)} para continuar gravando sem parar. Seus dados estão guardados.`,
    }
  }
  return {
    state,
    title: 'Teste grátis encerrado',
    text: 'Seus dados continuam guardados: dá para ver tudo e baixar o backup. Assine para voltar a gravar.',
  }
}

/** Aviso para quem usa o espaço, ou null se está tudo em dia ou se o cartão vai renovar. No teste grátis, o aviso é outro. */
export function accessNotice(
  { paidUntil, autoRenew, trial = false }: Pick<Subscription, 'paidUntil' | 'autoRenew'> & { trial?: boolean },
  now: Date,
): AccessNotice | null {
  if (paidUntil && trial) return trialNotice(paidUntil, now)
  const state = accessState(paidUntil, now)
  if (!paidUntil || state === 'active' || (state === 'ending' && autoRenew)) return null
  if (state === 'ending') {
    return { state, title: `O acesso vence ${whenText(daysLeft(paidUntil, now))}`, text: `Para continuar gravando, pague a assinatura até ${dateText(paidUntil)}.` }
  }
  if (state === 'late') {
    const lastDay = new Date(paidUntil.getTime() + GRACE_DAYS * DAY)
    return {
      state,
      title: 'O acesso venceu',
      text: `O vencimento foi em ${dateText(paidUntil)}. Sem o pagamento até ${dateText(lastDay)}, ele fica só para consulta.`,
    }
  }
  return {
    state,
    title: 'Acesso só para consulta',
    text: `O acesso venceu em ${dateText(paidUntil)}. Seus dados continuam guardados: dá para ver tudo e baixar o backup, mas não para gravar.`,
  }
}

/** Vencimento de uma conta aprovada agora. */
export function trialEnd(now: Date): Date {
  return endOfPaidDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + TRIAL_DAYS))
}

// ─── Planos e cobranças ──────────────────────────────────────────────────────

/** cycle é o nome da periodicidade no Asaas. */
export const PLANS = {
  mensal: { label: 'Mensal', price: 39.9, months: 1, cycle: 'MONTHLY' },
  anual: { label: 'Anual', price: 418.8, months: 12, cycle: 'YEARLY' },
} as const

export type PlanId = keyof typeof PLANS

/** Menor valor que o Asaas cobra. As regras do Firestore têm o mesmo número. */
export const MIN_PRICE = 10

/** Preço do plano. Quem tem preço mensal combinado só usa o mensal: para o anual, devolve null. */
export function planPrice(plan: PlanId, monthlyPrice: number | null): number | null {
  if (monthlyPrice === null) return PLANS[plan].price
  return plan === 'mensal' ? monthlyPrice : null
}

/** CPF ou CNPJ sem pontos, ou null se faltar algo. O CNPJ pode ter letras. Os dígitos quem confere é o Asaas. */
export function cleanDocument(raw: unknown): string | null {
  const document = typeof raw === 'string' ? raw.replace(/[^0-9a-z]/gi, '').toUpperCase() : ''
  return /^\d{11}$/.test(document) || /^[0-9A-Z]{12}\d{2}$/.test(document) ? document : null
}

/** "2027-01-10" → "10/01/2027" */
export const dayText = (day: string) => day.split('-').reverse().join('/')

/** Dia no Brasil, "2027-01-10", em qualquer fuso (o servidor roda em UTC). */
export function brazilDay(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(date)
}

const atNoonUtc = (day: string) => new Date(`${day}T12:00:00Z`)
const toDay = (date: Date) => date.toISOString().slice(0, 10)

/** Soma meses. No mês mais curto, fica no último dia dele. */
function addMonths(day: string, months: number): string {
  const [year, month, dayOfMonth] = day.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, month + months, 0, 12)).getUTCDate()
  return toDay(new Date(Date.UTC(year, month - 1 + months, Math.min(dayOfMonth, lastDay), 12)))
}

/**
 * Vencimento da primeira cobrança: o fim do acesso atual, para ninguém perder dias, ou hoje.
 * Nunca cai nos dias 29, 30 e 31, que não existem em todos os meses: passa para o dia 1.
 */
export function firstDueDay(paidUntil: Date, now: Date): string {
  const day = brazilDay(paidUntil > now ? paidUntil : now)
  return Number(day.slice(8)) > 28 ? `${addMonths(day, 1).slice(0, 8)}01` : day
}

/**
 * Novo vencimento depois de uma cobrança paga: um período a partir do vencimento dela, e não do
 * dia do pagamento. Assim, o mesmo aviso recebido duas vezes dá a mesma data. Quem paga depois da
 * tolerância já ficou sem gravar, e conta a partir do pagamento.
 */
export function paidUntilAfter(charge: { dueDay: string; paidDay: string; cycle: string }): Date {
  const plan = Object.values(PLANS).find(p => p.cycle === charge.cycle)
  if (!plan) throw new Error(`Periodicidade desconhecida: ${charge.cycle}`)
  const limit = toDay(new Date(atNoonUtc(charge.dueDay).getTime() + GRACE_DAYS * DAY))
  const start = charge.paidDay > limit ? charge.paidDay : charge.dueDay
  return new Date(`${addMonths(start, plan.months)}T23:59:59.999-03:00`)
}

/**
 * Vencimento que deixa a conta só para consulta na hora, depois de uma devolução: a tolerância já
 * passou. O minuto a mais cobre a diferença entre o relógio do servidor e o do Firestore.
 */
export function readOnlyFrom(now: Date): Date {
  return new Date(now.getTime() - GRACE_DAYS * DAY - 60_000)
}

/** Situação de uma conta na lista do suporte. */
export function accessLabel(paidUntil: Date | null, now: Date, trial = false): string {
  if (!paidUntil) return 'Sem vencimento'
  const state = accessState(paidUntil, now)
  if (trial) return state === 'readOnly' || state === 'late' ? `Teste grátis: acabou em ${dateText(paidUntil)}` : `Teste grátis até ${dateText(paidUntil)}`
  if (state === 'readOnly') return `Só consulta: venceu em ${dateText(paidUntil)}`
  return `${state === 'late' ? 'Venceu em' : 'Acesso até'} ${dateText(paidUntil)}`
}

// ─── Cancelamento ────────────────────────────────────────────────────────────

/** Motivos que a tela de cancelamento oferece. O servidor só aceita estes, e manda o texto ao dono. */
export const CANCEL_REASONS = {
  preco: 'O preço',
  'pouco-uso': 'Uso pouco',
  'outro-app': 'Vou usar outro app',
  falta: 'Falta algo que eu preciso',
  parei: 'Parei de atender',
  outro: 'Outro motivo',
} as const

export type CancelReason = keyof typeof CANCEL_REASONS

/** Tamanho máximo do comentário opcional do cancelamento. */
export const CANCEL_NOTE_MAX = 300

/** Motivo e comentário do cancelamento, limpos. Os dois são opcionais: cancelar nunca depende deles. */
export function cleanCancelReason(raw: unknown): { reason: string | null; note: string } {
  const body = typeof raw === 'object' && raw !== null ? raw as Record<string, unknown> : {}
  const reason = typeof body.motivo === 'string' && Object.hasOwn(CANCEL_REASONS, body.motivo) ? CANCEL_REASONS[body.motivo as CancelReason] : null
  const note = typeof body.comentario === 'string' ? body.comentario.replace(/\s+/g, ' ').trim().slice(0, CANCEL_NOTE_MAX) : ''
  return { reason, note }
}
