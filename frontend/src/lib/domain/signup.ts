/** Cadastro de profissionais: regras puras, sem acesso ao banco. */
import { cleanTenantName, TENANT_TYPES, type TenantType } from './tenant'
import { TERMS_VERSION } from './terms'
import { onlyDigits } from './text'

/** Limite também conferido pelas regras do Firestore. */
export const SIGNUP_NAME_MAX = 80
export const PASSWORD_MIN = 8

/** O que a pessoa informa, além do e-mail e da senha. O WhatsApp vai com DDD, só números. */
export interface SignupData {
  nome: string
  whatsapp: string
  negocio: string
  type: TenantType
  /** Versão dos termos que a pessoa aceitou */
  termos: string
}

/** Confere e limpa o formulário. Lança erro com o que falta. */
export function cleanSignup(raw: Omit<SignupData, 'type' | 'termos'> & { type: TenantType | null; aceite: boolean }): SignupData {
  const nome = raw.nome.trim().replace(/\s+/g, ' ')
  if (!nome) throw new Error('Informe o seu nome')
  if (nome.length > SIGNUP_NAME_MAX) throw new Error(`Use até ${SIGNUP_NAME_MAX} letras no seu nome`)
  if (!raw.negocio.trim()) throw new Error('Informe o nome do negócio')
  const negocio = cleanTenantName(raw.negocio)
  if (!raw.type) throw new Error('Escolha o tipo do negócio')
  const whatsapp = onlyDigits(raw.whatsapp)
  if (!/^\d{10,11}$/.test(whatsapp)) throw new Error('Informe o WhatsApp com DDD, ex.: (11) 99999-9999')
  if (!raw.aceite) throw new Error('Para continuar, leia e aceite os termos de uso e a política de privacidade')
  return { nome, whatsapp, negocio, type: raw.type, termos: TERMS_VERSION }
}

/** Lê o cadastro guardado no aparelho enquanto o e-mail não é confirmado. Se os termos mudaram, a tela pede de novo. */
export function readSignupDraft(raw: string | null): SignupData | null {
  try {
    const { nome, whatsapp, negocio, type, termos } = JSON.parse(raw ?? 'null')
    return cleanSignup({ nome, whatsapp, negocio, type: TENANT_TYPES.find(t => t === type) ?? null, aceite: termos === TERMS_VERSION })
  } catch {
    return null // ausente, corrompido ou incompleto: a tela pede de novo
  }
}

export type SignupStatus = 'pendente' | 'aprovado' | 'recusado'

export interface SignupRequest extends SignupData {
  id: string
  email: string
  status: SignupStatus
  createdAt: Date | null
}

const text = (value: unknown) => (typeof value === 'string' ? value : '')

/** Lê signupRequests/{uid}. Status desconhecido vale como pendente: nunca como aprovado. */
export function toSignupRequest(id: string, data: Record<string, unknown>, createdAt: Date | null): SignupRequest {
  return {
    id,
    nome: text(data.nome),
    email: text(data.email),
    whatsapp: text(data.whatsapp),
    negocio: text(data.negocio),
    type: TENANT_TYPES.find(t => t === data.type) ?? 'maquiagem',
    termos: text(data.termos),
    status: data.status === 'aprovado' || data.status === 'recusado' ? data.status : 'pendente',
    createdAt,
  }
}
