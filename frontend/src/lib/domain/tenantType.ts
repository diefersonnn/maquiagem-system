/**
 * O que muda de um tipo de espaço para o outro: só textos e sugestões. As telas são as mesmas.
 * Para criar um tipo, inclua em TENANT_TYPES (tenant.ts) e preencha os textos aqui.
 */
import type { TenantType } from './tenant'

export interface TenantTexts {
  /** Nome do tipo na tela */
  label: string
  /** Mensagens prontas, até a profissional escrever as próprias em Ajustes */
  templates: { reminder: string; winBack: string; birthday: string }
  purchaseCategories: string[]
  /** Serviços comuns, sugeridos enquanto a lista está quase vazia. O preço é sempre ela que põe. */
  serviceSuggestions: { name: string; duration: number }[]
  /** Exemplos que aparecem dentro dos campos vazios */
  examples: {
    service: string
    purchase: string
    sale: string
    allergies: string
    preferences: string
  }
}

const REMINDER = 'Oi, {nome}! Tudo bem? Passando para confirmar seu horário de {servico} {quando}, às {hora}. Posso confirmar?'

export const TENANT_TEXTS: Record<TenantType, TenantTexts> = {
  maquiagem: {
    label: 'Maquiagem',
    templates: {
      reminder: REMINDER,
      winBack: 'Oi, {nome}! Faz um tempinho que você não aparece por aqui. Quer agendar sua próxima make? Tenho horários livres nos próximos sábados.',
      birthday: 'Feliz aniversário, {nome}! Desejo um dia lindo. Se quiser comemorar com uma make, é só me chamar.',
    },
    serviceSuggestions: [
      { name: 'Maquiagem social', duration: 60 },
      { name: 'Maquiagem de noiva', duration: 120 },
      { name: 'Maquiagem de madrinha', duration: 75 },
      { name: 'Penteado', duration: 60 },
      { name: 'Maquiagem e penteado', duration: 120 },
      { name: 'Babyliss', duration: 45 },
    ],
    purchaseCategories: ['Base', 'Corretivo', 'Pó', 'Blush', 'Batom', 'Sombra', 'Cílios', 'Primer', 'Iluminador', 'Outros'],
    examples: {
      service: 'Maquiagem social',
      purchase: 'paleta de sombras',
      sale: 'venda de batom',
      allergies: 'cílios de seda, látex',
      preferences: 'prefere make leve, batom nude',
    },
  },
  estetica: {
    label: 'Estética',
    templates: {
      reminder: REMINDER,
      winBack: 'Oi, {nome}! Faz um tempinho que você não aparece por aqui. Quer agendar seu próximo horário? Tenho vagas nos próximos dias.',
      birthday: 'Feliz aniversário, {nome}! Desejo um dia lindo. Se quiser marcar um horário para comemorar, é só me chamar.',
    },
    serviceSuggestions: [
      { name: 'Limpeza de pele', duration: 90 },
      { name: 'Design de sobrancelha', duration: 30 },
      { name: 'Design com henna', duration: 45 },
      { name: 'Drenagem linfática', duration: 60 },
      { name: 'Massagem relaxante', duration: 60 },
      { name: 'Depilação', duration: 30 },
    ],
    purchaseCategories: ['Cremes e séruns', 'Descartáveis', 'Equipamentos', 'Higiene', 'Outros'],
    examples: {
      service: 'Limpeza de pele',
      purchase: 'creme para massagem',
      sale: 'venda de protetor solar',
      allergies: 'ácidos, látex',
      preferences: 'prefere massagem leve, sala mais quente',
    },
  },
}
