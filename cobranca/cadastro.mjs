/**
 * Aviso de cadastro novo: um e-mail para o dono do app quando alguém envia o pedido de cadastro.
 *
 * O app chama POST /cadastro logo depois de gravar o pedido, sem esperar a resposta. O servidor lê
 * o pedido com o token da própria pessoa, pelas regras do Firestore: sem pedido dela, nada sai.
 * Só avisa pedido pendente feito há pouco (JANELA_MIN) e uma vez por conta, então chamar de novo,
 * de propósito ou não, não manda outro e-mail. Qualquer falha aqui fica só no registro do Worker.
 *
 * Para funcionar, na Cloudflare: o domínio no Email Service (envio), o endereço de destino
 * verificado e o segredo AVISO_EMAIL. Sem eles, o servidor não avisa e o cadastro segue igual.
 */
import { PLATFORM_NAME } from '../frontend/src/lib/brand.ts'
import { TENANT_TEXTS } from '../frontend/src/lib/domain/tenantType.ts'
import { UserError } from './erro.mjs'
import { tokenUid } from './firebase.mjs'

/** Pedido mais antigo que isso não gera aviso: ele já está na fila do suporte. */
export const JANELA_MIN = 15
/** O mesmo de allowed_sender_addresses, no wrangler.jsonc */
const REMETENTE = 'avisos@meubrush.com.br'
/** Marca de "já avisado", guardada no cache da Cloudflare por um dia. */
const marca = uid => new Request(`https://aviso-cadastro.blush/${encodeURIComponent(uid)}`)

const docUrl = (env, uid) =>
  `${env.FIRESTORE_URL ?? 'https://firestore.googleapis.com'}/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/signupRequests/${encodeURIComponent(uid)}`

/** Sem quebra de linha, para não virar cabeçalho, e com tamanho limitado. */
const linha = (value, max = 80) => String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max)

/** Data e hora de Brasília, como "22/12/2026 15:30". */
const quando = date => date.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })

/** O e-mail: só o que o dono precisa para reconhecer a pessoa e aprovar. */
export function mensagem(env, pedido) {
  const tipo = TENANT_TEXTS[pedido.type]?.label ?? linha(pedido.type, 20)
  return {
    subject: `Cadastro novo no ${PLATFORM_NAME}: ${pedido.nome}`,
    text: [
      `${pedido.nome} pediu para usar o ${PLATFORM_NAME}.`,
      '',
      `Negócio: ${pedido.negocio} (${tipo})`,
      `E-mail: ${pedido.email}`,
      `Pedido em ${quando(pedido.createdAt)}, horário de Brasília.`,
      '',
      `Para aprovar ou recusar, entre com a conta de suporte: ${env.APP_ORIGIN}/dashboard`,
    ].join('\n'),
  }
}

/** Lê signupRequests/{uid} como a própria pessoa. null se não existe ou se o Firestore recusar o token. */
async function lerPedido(env, token, uid) {
  const response = await fetch(docUrl(env, uid), { headers: { Authorization: `Bearer ${token}` } })
  if (response.status === 401 || response.status === 403) throw new UserError(401, 'Entre de novo na sua conta.')
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Firestore: a leitura do pedido respondeu ${response.status}`)
  const { fields = {} } = await response.json()
  const createdAt = fields.createdAt?.timestampValue
  return {
    nome: linha(fields.nome?.stringValue),
    negocio: linha(fields.negocio?.stringValue, 60),
    email: linha(fields.email?.stringValue, 120),
    type: fields.type?.stringValue ?? '',
    status: fields.status?.stringValue ?? '',
    createdAt: createdAt ? new Date(createdAt) : null,
  }
}

/** POST /cadastro. Responde {} mesmo quando não avisa: o app não espera nada daqui. */
export async function signupNotice(env, request, now = new Date()) {
  const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1] ?? ''
  const uid = tokenUid(token)
  if (!uid) throw new UserError(401, 'Entre de novo na sua conta.')
  if (!env.AVISO_EMAIL?.trim() || !env.EMAIL_AVISO) return {}

  const pedido = await lerPedido(env, token, uid)
  const recente = pedido?.createdAt && now - pedido.createdAt >= -60_000 && now - pedido.createdAt < JANELA_MIN * 60_000
  if (!pedido || pedido.status !== 'pendente' || !recente || !pedido.nome) return {}

  const cache = globalThis.caches?.default
  if (await cache?.match(marca(uid))) return {}
  // Marca antes de enviar: um segundo pedido no mesmo instante já encontra a marca
  await cache?.put(marca(uid), new Response('1', { headers: { 'Cache-Control': 'max-age=86400' } }))
  try {
    await env.EMAIL_AVISO.send({
      from: { email: REMETENTE, name: PLATFORM_NAME },
      to: env.AVISO_EMAIL.trim(),
      ...mensagem(env, pedido),
    })
    console.log(`Cadastro novo: aviso enviado (${uid})`)
  } catch (err) {
    console.error(`Cadastro novo: o aviso não saiu (${uid}). ${err.code ?? ''} ${err.message}`)
  }
  return {}
}
