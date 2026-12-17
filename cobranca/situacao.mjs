/**
 * O que a situação de uma cobrança no Asaas significa para o acesso. Funções puras.
 * Campos: https://docs.asaas.com/reference/recuperar-uma-unica-cobranca e https://docs.asaas.com/docs/estornos
 */

const PAID = ['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH']
const DISPUTED = ['CHARGEBACK_REQUESTED', 'CHARGEBACK_DISPUTE']

/** Só o estorno concluído conta: a lista também traz os pedidos, os que esperam autorização e os cancelados. */
const refunds = payment => (payment.refunds ?? []).filter(r => r.status === 'DONE')

/** Devolvida, no todo ou em parte, ou contestada no cartão. Com estorno parcial, a situação pode continuar "recebida". */
export const isReversed = payment => ['REFUNDED', ...DISPUTED].includes(payment.status) || refunds(payment).length > 0

/** Paga, sem nenhum estorno. Quando você vence uma contestação, ela volta a "paga", mas quem devolve o acesso é o suporte. */
export const isPaid = payment => PAID.includes(payment.status) && refunds(payment).length === 0 && !payment.chargeback

/** Dia em que a pessoa pagou, "2027-01-10". */
export const paidDay = payment => payment.clientPaymentDate ?? payment.confirmedDate ?? payment.paymentDate ?? payment.dueDate

/** Dia da contestação ou do último estorno, ou '' se não houve (ou se o Asaas não disse). */
export const reversalDay = payment => payment.chargeback?.disputeStartDate
  ?? refunds(payment).map(r => (r.effectiveDate ?? r.dateCreated ?? '').slice(0, 10)).sort().at(-1) ?? ''

/** Um pagamento de outra assinatura, feito depois da devolução, vale: o aviso repetido ou atrasado não tira esse acesso. */
export const paidAgain = (reversed, payments) => reversalDay(reversed) !== ''
  && payments.some(p => p.subscription && p.subscription !== reversed.subscription && isPaid(p) && paidDay(p) > reversalDay(reversed))

/** Uma devolução depois deste pagamento, mesmo de outra cobrança, já encerrou o acesso dele. O cartão avisa duas vezes, com um mês entre elas. */
export const endedLater = (paid, payments) => payments.some(p => reversalDay(p) > paidDay(paid))
