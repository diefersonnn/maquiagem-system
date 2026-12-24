/**
 * Cartão "Primeiros passos" da tela Hoje: o que mostra valor no teste grátis, marcado pelos
 * próprios dados (nada a mais é gravado no banco). Função pura.
 */
export interface FirstStepsState {
  services: number
  clients: number
  hasWorkingHours: boolean
  installed: boolean
}

export type FirstStepId = 'servicos' | 'horario' | 'clientes' | 'instalar'

export interface FirstStep {
  id: FirstStepId
  /** Texto do link enquanto falta */
  todo: string
  /** Texto quando já foi feito */
  done: string
  hint: string
  href: string
  complete: boolean
}

export function firstSteps(s: FirstStepsState): FirstStep[] {
  return [
    {
      id: 'servicos', todo: 'Comece pelos seus serviços', done: 'Serviços cadastrados',
      hint: 'O que você faz, com preço e duração.', href: '/settings?tab=servicos', complete: s.services > 0,
    },
    {
      id: 'horario', todo: 'Diga quando você atende', done: 'Horário de trabalho definido',
      hint: 'A agenda sugere só horários livres no expediente.', href: '/settings?tab=agenda', complete: s.hasWorkingHours,
    },
    {
      id: 'clientes', todo: 'Traga as suas clientes', done: 'Clientes cadastradas',
      hint: 'Importe os contatos do celular ou de uma planilha.', href: '/settings?tab=importar', complete: s.clients > 0,
    },
    {
      id: 'instalar', todo: 'Instale o app no celular', done: 'App instalado',
      hint: 'Abre da tela inicial, em tela cheia.', href: '/settings?tab=instalar', complete: s.installed,
    },
  ]
}

/**
 * Some quando os passos do próprio espaço (serviços, horário e clientes) estão feitos. Instalar o
 * app aparece junto, mas sozinho não segura o cartão: quem já usa o Blush no navegador há meses
 * não ganha um "Primeiros passos" de repente.
 */
export function allDone(steps: FirstStep[]): boolean {
  return steps.every(s => s.complete || s.id === 'instalar')
}

/** Com esta quantidade de clientes, o espaço já passou do começo: o cartão não aparece. */
export const SETTLED_CLIENTS = 10

export function showFirstSteps(state: FirstStepsState): boolean {
  return state.clients < SETTLED_CLIENTS && !allDone(firstSteps(state))
}
