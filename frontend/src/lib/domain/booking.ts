/**
 * A cliente pede um horário pela Minha página. Regras puras.
 *
 * O pedido fica no servidor das páginas (pasta pagina/), nunca direto no Firestore: quem não tem
 * login não grava no banco da agenda. A profissional vê o pedido no app, aceita (o app cria o
 * atendimento) ou recusa, e o pedido é apagado. O que sobrar some em 30 dias.
 *
 * O servidor das páginas também usa este arquivo: só tipos podem ser importados aqui.
 */
import type { PublicPage } from './publicPage'

export const BOOKING_LIMITS = { name: 60, note: 200 } as const
/** Pedidos esperando resposta em uma página; passando disso, a página para de aceitar até ela responder */
export const BOOKING_MAX_PENDING = 30
/** Pedidos por aparelho (endereço de internet) por hora, contra robôs */
export const BOOKING_PER_HOUR = 5
/** Pedido sem resposta é apagado depois disso */
export const BOOKING_KEEP_DAYS = 30

export interface BookingRequest {
  id: string
  /** Horário pedido, no fuso da profissional ("2026-12-24T14:00-03:00") */
  at: string
  serviceId: string
  serviceName: string
  price: number | null
  name: string
  /** WhatsApp com DDD, só números */
  phone: string
  note: string
  createdAt: number
}

/** A página aceita pedidos: está ligado, mostra horários livres e tem serviço para escolher. */
export function acceptsBooking(page: Pick<PublicPage, 'booking' | 'showTimes' | 'services'>): boolean {
  return page.booking && page.showTimes && page.services.length > 0
}

const line = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/**
 * Confere o formulário que a cliente mandou. Lança erro com a frase que ela vê.
 * honeypot: campo escondido que só robô preenche.
 */
export function cleanBooking(
  form: Record<string, unknown>,
  page: Pick<PublicPage, 'services'>,
  freeTimes: string[],
): Omit<BookingRequest, 'id' | 'createdAt'> {
  if (line(form.site, 10)) throw new Error('Não foi possível enviar o pedido.')
  const at = typeof form.h === 'string' ? form.h : ''
  if (!freeTimes.includes(at)) throw new Error('Esse horário não está mais livre. Volte e escolha outro.')
  const service = page.services.find(s => s.id === form.servico)
  if (!service) throw new Error('Escolha o serviço.')
  const name = line(form.nome, BOOKING_LIMITS.name)
  if (name.length < 2) throw new Error('Informe o seu nome.')
  let phone = typeof form.whatsapp === 'string' ? form.whatsapp.replace(/\D/g, '') : ''
  if (phone.length === 13 && phone.startsWith('55')) phone = phone.slice(2)
  if (!/^\d{10,11}$/.test(phone)) throw new Error('Confira o WhatsApp, com DDD.')
  return { at, serviceId: service.id, serviceName: service.name, price: service.price, name, phone, note: line(form.obs, BOOKING_LIMITS.note) }
}

/** Mensagem para a cliente quando a profissional aceita. */
export function acceptedMessage(info: { firstName: string; serviceName: string; when: string; time: string }): string {
  return `Oi, ${info.firstName}! Recebi o seu pedido pela minha página. Está confirmado: ${info.serviceName} ${info.when}, às ${info.time}. Até lá!`
}

/** Mensagem para a cliente quando a profissional não pode. */
export function declinedMessage(info: { firstName: string; when: string; time: string }): string {
  return `Oi, ${info.firstName}! Recebi o seu pedido pela minha página, mas ${info.when}, às ${info.time}, não consigo atender. Quer ver outro horário?`
}

/** Nome e sobrenome para o cadastro da cliente: o primeiro nome e o resto. */
export function splitName(name: string): { firstName: string; lastName: string } {
  const [firstName = '', ...rest] = name.trim().split(/\s+/)
  return { firstName, lastName: rest.join(' ') }
}
