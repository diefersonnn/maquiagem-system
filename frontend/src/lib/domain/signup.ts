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

/** O formulário como está na tela */
export interface SignupForm {
  nome: string
  whatsapp: string
  negocio: string
  type: TenantType | null
  aceite: boolean
}

export type SignupErrors = Partial<Record<keyof SignupForm, string>>

const cleanName = (nome: string) => nome.trim().replace(/\s+/g, ' ')

/** O que falta em cada campo, na ordem da tela. Sem nada, o formulário pode ser enviado. */
export function signupErrors(raw: SignupForm): SignupErrors {
  const errors: SignupErrors = {}
  const nome = cleanName(raw.nome)
  if (!nome) errors.nome = 'Informe o seu nome'
  else if (nome.length > SIGNUP_NAME_MAX) errors.nome = `Use até ${SIGNUP_NAME_MAX} letras no seu nome`
  if (!/^\d{10,11}$/.test(onlyDigits(raw.whatsapp))) errors.whatsapp = 'Informe o WhatsApp com o DDD'
  if (!raw.negocio.trim()) errors.negocio = 'Informe o nome do negócio'
  else {
    try {
      cleanTenantName(raw.negocio)
    } catch (err) {
      errors.negocio = (err as Error).message
    }
  }
  if (!raw.type) errors.type = 'Escolha o tipo do negócio'
  if (!raw.aceite) errors.aceite = 'Para continuar, leia e aceite os termos de uso e a política de privacidade'
  return errors
}

/** Confere e limpa o formulário. Lança erro com o primeiro campo que falta. */
export function cleanSignup(raw: SignupForm): SignupData {
  const [error] = Object.values(signupErrors(raw))
  if (error || !raw.type) throw new Error(error)
  return { nome: cleanName(raw.nome), whatsapp: onlyDigits(raw.whatsapp), negocio: cleanTenantName(raw.negocio), type: raw.type, termos: TERMS_VERSION }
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
