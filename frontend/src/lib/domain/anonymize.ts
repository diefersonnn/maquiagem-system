/**
 * Anonimizar uma cliente (pedido de exclusão, LGPD). O cadastro fica, sem nada que identifique a pessoa,
 * para o histórico e os valores do Caixa continuarem certos. Funções puras.
 */

export const REMOVED_NAME = 'Cadastro removido'

/** No máximo isso de documentos numa gravação só (o limite do Firestore é 500). */
export const MAX_ANONYMIZE_WRITES = 450

/** Campos do cadastro depois de anonimizar: nome genérico, sem contato, ficha nem anotações. */
export function anonymizedClientFields() {
  return {
    firstName: 'Cadastro',
    lastName: 'removido',
    contactType: 'whatsapp' as const,
    phone: '',
    instagram: '',
    facebook: '',
    birthday: '',
    skinType: '',
    allergies: '',
    preferences: '',
    notes: '',
    tags: [] as string[],
    log: [] as never[],
    healthConsentAt: null,
  }
}

/** Tira o nome da pessoa de um texto ("Maquiagem - Ana Souza" vira "Maquiagem - Cadastro removido"). */
export function withoutName(text: string, names: string[]): string {
  const parts = [...new Set(names.map(n => n.trim()).filter(n => n.length >= 2))]
    .sort((a, b) => b.length - a.length) // o nome completo antes do primeiro nome
    .map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (parts.length === 0) return text
  // Uma passada só, e só a palavra inteira: "Ana" não mexe em "Banana" nem no texto já trocado
  return text.replace(new RegExp(`(?<!\\p{L})(?:${parts.join('|')})(?!\\p{L})`, 'giu'), REMOVED_NAME)
}

export interface AnonymizePlan {
  appointments: { id: string; fields: { clientName: string; notes: null } }[]
  financials: { id: string; fields: { description: string } }[]
}

/**
 * O que muda nos atendimentos e lançamentos da cliente. Observações dos atendimentos saem inteiras,
 * porque podem ter qualquer coisa sobre a pessoa. Lançamento sem o nome na descrição não muda.
 */
export function planAnonymize(
  names: string[],
  appointments: { id: string }[],
  financials: { id: string; description: string }[],
): AnonymizePlan {
  const plan: AnonymizePlan = {
    appointments: appointments.map(a => ({ id: a.id, fields: { clientName: REMOVED_NAME, notes: null } })),
    financials: financials
      .map(f => ({ id: f.id, description: withoutName(f.description, names) }))
      .filter((f, i) => f.description !== financials[i].description)
      .map(f => ({ id: f.id, fields: { description: f.description } })),
  }
  if (plan.appointments.length + plan.financials.length + 1 > MAX_ANONYMIZE_WRITES) {
    throw new Error('Esta cliente tem histórico demais para anonimizar de uma vez. Fale com o suporte.')
  }
  return plan
}
