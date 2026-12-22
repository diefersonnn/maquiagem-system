/**
 * "Dados desta cliente": o que o app guarda sobre uma pessoa, num texto simples para entregar a ela
 * quando pedir (LGPD, direito de acesso). Função pura.
 */
import { format } from 'date-fns'
import type { AppointmentStatus, Client } from '@/types'
import { formatBirthday, fullName } from './clients'
import { STATUS_LABEL } from './status'

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const day = (d: Date) => format(d, 'dd/MM/yyyy')
const dayTime = (d: Date) => format(d, "dd/MM/yyyy 'às' HH:mm")

export interface ClientDataVisit {
  date: Date
  serviceLabel: string
  status: AppointmentStatus
  value: number
  deposit: number
  paymentLabel: string | null
  notes: string | null
}

export function clientDataText(client: Client, visits: ClientDataVisit[], business: string, now: Date): string {
  const line = (label: string, value: string | null | undefined) => (value?.trim() ? [`${label}: ${value.trim()}`] : [])
  const contact = [
    ...line('WhatsApp', client.phone),
    ...line('Instagram', client.instagram),
    ...line('Facebook', client.facebook),
  ]
  const record = [
    ...line('Aniversário', formatBirthday(client.birthday)),
    ...line('Pele', client.skinType),
    ...line('Alergias', client.allergies),
    ...(client.allergies?.trim() && client.healthConsentAt ? [`Autorização para anotar alergias: ${day(client.healthConsentAt)}`] : []),
    ...line('Preferências', client.preferences),
    ...line('Observações', client.notes),
    ...line('Etiquetas', (client.tags ?? []).join(', ')),
    ...(client.log ?? []).map(n => `Anotação de ${day(n.at)}: ${n.text}`),
  ]
  const history = [...visits]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .map(v => {
      const parts = [dayTime(v.date), v.serviceLabel, STATUS_LABEL[v.status], money.format(v.value)]
      if (v.deposit > 0) parts.push(`sinal de ${money.format(v.deposit)}`)
      if (v.paymentLabel) parts.push(v.paymentLabel)
      return `- ${parts.join(' · ')}${v.notes?.trim() ? `\n  Observação: ${v.notes.trim()}` : ''}`
    })

  return [
    `Dados de ${fullName(client) || 'cliente'} guardados por ${business || 'quem atende você'}`,
    `Gerado em ${dayTime(now)}`,
    '',
    'CADASTRO',
    `Nome: ${fullName(client)}`,
    ...contact,
    ...(client.createdAt ? [`Cadastrado em: ${day(client.createdAt)}`] : []),
    '',
    'FICHA',
    ...(record.length ? record : ['Nada anotado.']),
    '',
    `ATENDIMENTOS (${visits.length})`,
    ...(history.length ? history : ['Nenhum.']),
    '',
  ].join('\n')
}

/** Nome do arquivo: dados-ana-souza-2026-12-22.txt */
export function clientDataFileName(client: Client, now: Date): string {
  const slug = fullName(client)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cliente'
  return `dados-${slug}-${format(now, 'yyyy-MM-dd')}.txt`
}
