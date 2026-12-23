'use client'

import { useSyncExternalStore } from 'react'

/**
 * Texto da busca de Clientes, para continuar ao abrir uma ficha e voltar. Fica só na memória desta
 * página: pode ter nome ou telefone, então não vai para o endereço nem para o aparelho. Trocar de
 * espaço ou sair da conta recarrega o app e apaga.
 */
let text = ''
const listeners = new Set<() => void>()

export function setClientSearch(value: string) {
  if (value === text) return
  text = value
  listeners.forEach(notify => notify())
}

export function clearClientSearch() {
  setClientSearch('')
}

export function useClientSearch(): string {
  return useSyncExternalStore(
    notify => {
      listeners.add(notify)
      return () => { listeners.delete(notify) }
    },
    () => text,
    () => '',
  )
}
