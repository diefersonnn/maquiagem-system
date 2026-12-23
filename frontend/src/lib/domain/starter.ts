/**
 * Espaço recém-aprovado: começa com as formas de pagamento mais usadas, para o primeiro
 * agendamento não travar. Os serviços ficam com a profissional (cada uma tem os seus), e a
 * tela Hoje avisa enquanto não houver nenhum.
 */

/** Ids fixos: duas abas abertas ao mesmo tempo gravam o mesmo documento, sem repetir. */
export const STARTER_PAYMENT_METHODS = [
  { id: 'inicial-pix', name: 'Pix' },
  { id: 'inicial-dinheiro', name: 'Dinheiro' },
  { id: 'inicial-credito', name: 'Cartão de crédito' },
  { id: 'inicial-debito', name: 'Cartão de débito' },
] as const

/**
 * Só um espaço vazio de verdade recebe as formas prontas: sem clientes, serviços nem formas
 * (nem desativadas). Quem já usa o app e tirou todas as formas não ganha nenhuma de volta.
 */
export function needsStarterPayments(counts: { clients: number; services: number; paymentMethods: number }): boolean {
  return counts.clients === 0 && counts.services === 0 && counts.paymentMethods === 0
}
