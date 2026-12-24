/**
 * E-mails para o dono do app: cadastro novo, cancelamento, cartão recusado, devolução e aviso do
 * Asaas que não deu para processar. Saem pelo Email Service da Cloudflare (binding EMAIL_AVISO),
 * que no plano grátis só entrega para endereços verificados na conta: serve para o dono, e não
 * para clientes. Sem o binding ou o segredo AVISO_EMAIL, nada sai e o resto segue igual.
 */
import { PLATFORM_NAME } from '../frontend/src/lib/brand.ts'

/** O mesmo de allowed_sender_addresses, no wrangler.jsonc */
export const REMETENTE = 'avisos@meubrush.com.br'

/** Sem quebra de linha, para não virar cabeçalho, e com tamanho limitado. */
export const linha = (value, max = 80) => String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max)

/** Data e hora de Brasília, como "22/12/2026 15:30". */
export const quando = date => date.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })

/** Dá para avisar o dono? */
export const podeAvisar = env => Boolean(env.AVISO_EMAIL?.trim() && env.EMAIL_AVISO)

/**
 * Manda o e-mail ao dono. Nunca lança erro: uma falha aqui fica só no registro do Worker e não
 * atrapalha o que a pessoa estava fazendo. Devolve true se o envio foi aceito.
 */
export async function avisarDono(env, { assunto, texto }) {
  if (!podeAvisar(env)) return false
  try {
    await env.EMAIL_AVISO.send({
      from: { email: REMETENTE, name: PLATFORM_NAME },
      to: env.AVISO_EMAIL.trim(),
      subject: linha(assunto, 150),
      text: texto,
    })
    return true
  } catch (err) {
    console.error(`Aviso ao dono não saiu (${linha(assunto, 60)}). ${err.code ?? ''} ${err.message}`)
    return false
  }
}

/** "Ana Souza (ana@exemplo.com)", para o dono reconhecer a conta. */
export const quem = account => {
  const nome = linha(account?.name, 60) || 'Conta sem nome'
  const email = linha(account?.email, 120)
  return email ? `${nome} (${email})` : nome
}
