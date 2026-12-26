/**
 * Quando o preço de um plano baixa, quem já assina passa a pagar o novo na próxima cobrança.
 * O Asaas guarda o valor dentro de cada assinatura, então mudar PLANS não basta: todo dia, junto
 * com a verificação da fila, as assinaturas ativas acima do preço atual do plano descem para ele,
 * e as cobranças ainda não pagas também. Só baixa, nunca sobe, e não mexe em quem tem preço
 * combinado com o suporte. Depois da primeira vez, não sobra nada para mudar.
 */
import { PLANS } from '../frontend/src/lib/domain/subscription.ts'
import * as asaas from './asaas.mjs'
import { avisarDono, quem } from './aviso.mjs'
import { readAccount } from './firebase.mjs'

const reais = value => `R$ ${Number(value ?? 0).toFixed(2).replace('.', ',')}`
const planOf = cycle => Object.values(PLANS).find(p => p.cycle === cycle) ?? null

/** Assinatura do app que paga mais que o plano dela custa hoje. */
export function acimaDoPreco(sub) {
  const plan = planOf(sub.cycle)
  return Boolean(plan && /^[\w-]+$/.test(sub.externalReference ?? '') && Number(sub.value) > plan.price + 0.001)
}

/** Devolve quantas assinaturas baixaram. */
export async function baixarPrecos(env) {
  const mudadas = []
  for (const sub of (await asaas.activeAll(env)).filter(acimaDoPreco)) {
    const account = await readAccount(env, sub.externalReference)
    // Preço combinado vale mais que a tabela; conta que não paga não tem o que baixar
    if (!account || account.role !== 'admin' || !account.paidUntil || account.monthlyPrice !== null) continue
    const price = planOf(sub.cycle).price
    await asaas.updateSubscriptionValue(env, sub.id, price)
    console.log(`Assinatura ${sub.id} (${account.uid}): de ${reais(sub.value)} para ${reais(price)}`)
    mudadas.push(`• ${quem(account)}: de ${reais(sub.value)} para ${reais(price)}`)
  }
  if (mudadas.length > 0) {
    await avisarDono(env, {
      assunto: `Preço novo aplicado em ${mudadas.length} assinatura(s)`,
      texto: [
        'Estas assinaturas pagavam mais que o preço atual do plano. A próxima cobrança, e as que ainda não foram pagas, já saem com o valor novo:',
        '',
        ...mudadas,
      ].join('\n'),
    })
  }
  return mudadas.length
}
