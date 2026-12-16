/**
 * Acesso por assinatura: regras puras, sem acesso ao banco.
 *
 * O campo pagoAte de users/{uid} guarda o fim do último dia pago. Sem ele, o acesso não vence.
 * Alguns dias depois do vencimento, a conta passa a só consultar: as regras do Firestore
 * recusam as gravações, e o app avisa antes de tentar.
 */

/** Dias depois do vencimento em que ainda dá para gravar. As regras do Firestore têm o mesmo número. */
export const GRACE_DAYS = 5

/** Dias antes do vencimento em que o aviso aparece. */
export const NOTICE_DAYS = 3

const DAY = 86_400_000

export const READ_ONLY_MESSAGE = 'A assinatura venceu, e o acesso está só para consulta.'

/** Em dia, perto de vencer, vencido (ainda grava) ou só para consulta. */
export type AccessState = 'active' | 'ending' | 'late' | 'readOnly'

/** "Pago até 10/01" vale até o último instante do dia 10. */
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

/** Aviso para quem usa o espaço, ou null se está tudo em dia. */
export function accessNotice(paidUntil: Date | null, now: Date): AccessNotice | null {
  const state = accessState(paidUntil, now)
  if (!paidUntil || state === 'active') return null
  if (state === 'ending') {
    const days = daysLeft(paidUntil, now)
    const when = days <= 0 ? 'hoje' : days === 1 ? 'amanhã' : `em ${days} dias`
    return { state, title: `A assinatura vence ${when}`, text: `O acesso está pago até ${dateText(paidUntil)}.` }
  }
  if (state === 'late') {
    const lastDay = new Date(paidUntil.getTime() + GRACE_DAYS * DAY)
    return {
      state,
      title: 'A assinatura venceu',
      text: `O vencimento foi em ${dateText(paidUntil)}. Sem o pagamento até ${dateText(lastDay)}, o acesso fica só para consulta.`,
    }
  }
  return {
    state,
    title: 'Acesso só para consulta',
    text: `A assinatura venceu em ${dateText(paidUntil)}. Seus dados continuam guardados: dá para ver tudo e baixar o backup, mas não para gravar.`,
  }
}

/** Situação de uma conta na lista do suporte. */
export function accessLabel(paidUntil: Date | null, now: Date): string {
  if (!paidUntil) return 'Sem vencimento'
  const state = accessState(paidUntil, now)
  if (state === 'readOnly') return `Só consulta: venceu em ${dateText(paidUntil)}`
  return `${state === 'late' ? 'Venceu em' : 'Pago até'} ${dateText(paidUntil)}`
}
