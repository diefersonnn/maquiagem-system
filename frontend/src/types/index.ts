import type { ClientNote } from '@/lib/domain/notes'
import type { WorkingHours } from '@/lib/domain/workingHours'
import type { PixSettings } from '@/lib/domain/pix'
export type ContactType = 'whatsapp' | 'instagram' | 'facebook'

export interface Client {
  id: string
  firstName: string
  lastName: string
  phone: string               // número do WhatsApp; '' quando o contato é por outro sistema
  contactType?: ContactType   // ausente nos cadastros antigos = 'whatsapp'
  instagram?: string          // ex.: '@maria.make' (sempre minúsculo)
  facebook?: string           // nome como aparece no Facebook
  // Ficha (opcional)
  birthday?: string           // 'MM-DD', sem ano
  skinType?: string
  allergies?: string
  anonymizedAt?: Date | null   // cadastro anonimizado a pedido da cliente (LGPD)
  healthConsentAt?: Date | null // quando a cliente autorizou anotar alergias (informação de saúde)
  preferences?: string
  notes?: string
  /** Etiquetas para filtrar e mandar mensagem em grupo ('noiva 2027', 'indicação') */
  tags?: string[]
  /** Anotações com data, da mais nova para a mais antiga */
  log?: ClientNote[]
  createdAt: Date | null
  updatedAt: Date | null
}

export interface Service {
  id: string
  name: string
  price: number
  /** Minutos que o serviço leva (opcional: sem ele, vale o intervalo de Ajustes) */
  duration?: number | null
  active: boolean
  createdAt: Date | null
}

export interface PaymentMethod {
  id: string
  name: string
  active: boolean
  createdAt: Date | null
}

export type AppointmentStatus = 'SCHEDULED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW'

export interface Appointment {
  id: string
  clientId: string
  serviceId: string
  paymentMethodId: string | null
  date: Date
  status: AppointmentStatus
  notes: string | null
  value: number
  deposit: number               // sinal já pago (0 quando não há)
  /** Quando há mais de um serviço: a lista, com o preço e a duração de cada um no dia */
  services?: { id: string; name: string; price: number; duration: number | null }[] | null
  duration?: number | null      // minutos que ocupa, gravado no agendamento (antigos: sem, vale o intervalo)
  clientName: string | null     // gravado no atendimento a partir de agora (os antigos não têm)
  /** Sessão de um pacote já pago (o valor do atendimento fica 0) */
  packageId?: string | null
  serviceName: string | null
  createdAt: Date | null
  updatedAt: Date | null
}

/** Atendimento com cliente, serviço e forma de pagamento já resolvidos para exibir. */
export interface AppointmentView extends Appointment {
  client: Client | null
  service: Service | null
  paymentMethod: PaymentMethod | null
  clientLabel: string
  serviceLabel: string
}

/** Pacote de sessões vendido para uma cliente. As sessões feitas saem dos atendimentos (packageId). */
export interface Package {
  id: string
  clientId: string
  clientName: string
  serviceId: string
  serviceName: string
  total: number
  price: number
  paymentMethodId: string | null
  soldAt: Date
  expiresAt: Date | null
  notes: string | null
  /** A receita da venda no Caixa */
  financialId: string | null
  createdAt: Date | null
}

export type FinancialType = 'INCOME' | 'EXPENSE'

export interface Financial {
  id: string
  type: FinancialType
  kind: 'deposit' | 'balance' | null   // receitas de atendimento: sinal ou restante (antigas: null = valor cheio)
  clientId: string | null
  appointmentId: string | null
  inventoryId: string | null
  paymentMethodId: string | null
  description: string
  value: number
  date: Date          // como está gravado
  day: Date           // dia efetivo, para exibir e agrupar (ver effectiveDay)
  category: string | null
  createdAt: Date | null
}

export interface InventoryItem {
  id: string
  name: string
  value: number
  purchaseDate: Date
  day: Date
  notes: string | null
  category: string | null
  financialId: string | null
  createdAt: Date | null
  /** Unidades que ainda restam desta compra; null = compra sem controle de estoque */
  quantity: number | null
  /** Avisar quando o produto chegar nesta quantidade */
  minQuantity: number | null
}

export interface AppSettings {
  intervalMinutes: number
  reminderTemplate: string
  winBackTemplate: string
  birthdayTemplate: string
  /** Horário de trabalho e almoço (Ajustes › Horário de trabalho) */
  workingHours: WorkingHours
  /** A página pública mostra os horários livres: o app mantém a lista atualizada */
  publicTimes: boolean
  /** A Minha página aceita pedidos de horário: o app busca os pedidos */
  pageBooking: boolean
  /** O horário de trabalho já foi salvo (sem ele, vale o padrão de todo dia das 6h às 21h) */
  hasWorkingHours: boolean
  /** Chave Pix para pedir o sinal (Ajustes › Pix para o sinal); null enquanto não foi cadastrada */
  pix: PixSettings | null
}
