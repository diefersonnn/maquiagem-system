/**
 * Lembrete do Pix, sem custo: os avisos do Asaas por e-mail e SMS são pagos, e o e-mail da
 * Cloudflare só entrega para o dono. Então, todo dia, junto com a verificação da fila, o dono
 * recebe a lista de quem tem Pix vencendo em 3 dias ou que venceu ontem, com uma mensagem pronta
 * para colar no WhatsApp ou no e-mail de cada pessoa. Sem ninguém na lista, nada sai.
 * Dentro do app, a faixa de vencimento continua aparecendo para a própria pessoa.
 */
import { PLATFORM_NAME } from '../frontend/src/lib/brand.ts'
import { brazilDay, dayText } from '../frontend/src/lib/domain/subscription.ts'
import * as asaas from './asaas.mjs'
import { avisarDono, linha, podeAvisar, quem } from './aviso.mjs'
import { readAccount } from './firebase.mjs'

/** Dias antes do vencimento em que a pessoa entra na lista. */
export const DIAS_ANTES = 3

const DAY = 86_400_000
const reais = value => `R$ ${Number(value ?? 0).toFixed(2).replace('.', ',')}`
const primeiroNome = name => linha(name, 60).split(' ')[0] || ''

/** Só cobranças de assinaturas do app, de contas que ainda pagam. */
async function pessoas(env, payments) {
  const list = []
  for (const payment of payments) {
    if (!payment.subscription || !/^[\w-]+$/.test(payment.externalReference ?? '')) continue
    const account = await readAccount(env, payment.externalReference).catch(() => null)
    if (!account || account.role !== 'admin' || !account.paidUntil) continue
    list.push({ account, payment })
  }
  return list
}

/** Uma pessoa no e-mail: quem é, quando vence, o link e a mensagem pronta. */
function bloco({ account, payment }, venceu) {
  const nome = primeiroNome(account.name)
  const dia = dayText(payment.dueDate)
  const pronta = venceu
    ? `Oi${nome ? `, ${nome}` : ''}! A assinatura do ${PLATFORM_NAME} venceu em ${dia}. Para continuar gravando, pague no Pix por este link: ${payment.invoiceUrl}`
    : `Oi${nome ? `, ${nome}` : ''}! A assinatura do ${PLATFORM_NAME} vence em ${dia}. Para pagar no Pix: ${payment.invoiceUrl}`
  return [
    `• ${quem(account)}, ${reais(payment.value)}, ${venceu ? 'venceu' : 'vence'} em ${dia}`,
    `  Mensagem pronta: ${pronta}`,
  ].join('\n')
}

/** O e-mail do dia, ou null se não há ninguém. Função pura, para os testes. */
export function mensagemLembrete(vencendo, vencidos) {
  if (vencendo.length + vencidos.length === 0) return null
  const partes = []
  if (vencendo.length) partes.push(`Pix que vence em ${DIAS_ANTES} dias:`, '', ...vencendo.map(p => bloco(p, false)), '')
  if (vencidos.length) partes.push('Pix que venceu ontem (ainda grava por alguns dias):', '', ...vencidos.map(p => bloco(p, true)), '')
  partes.push(`A própria pessoa também vê o aviso dentro do ${PLATFORM_NAME}. Quem paga no cartão não entra nesta lista.`)
  const total = vencendo.length + vencidos.length
  return {
    assunto: `Lembrete do Pix: ${total} ${total === 1 ? 'pessoa' : 'pessoas'} para avisar`,
    texto: partes.join('\n'),
  }
}

/** Monta e manda o lembrete do dia. Devolve quantas pessoas entraram. */
export async function lembretePix(env, now = new Date()) {
  if (!podeAvisar(env)) return 0
  const daqui = brazilDay(new Date(now.getTime() + DIAS_ANTES * DAY))
  const ontem = brazilDay(new Date(now.getTime() - DAY))
  const vencendo = await pessoas(env, await asaas.pixDueOn(env, daqui, 'PENDING'))
  const vencidos = await pessoas(env, await asaas.pixDueOn(env, ontem, 'OVERDUE'))
  const mensagem = mensagemLembrete(vencendo, vencidos)
  if (mensagem) await avisarDono(env, mensagem)
  return vencendo.length + vencidos.length
}
