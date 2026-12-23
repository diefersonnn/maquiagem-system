'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { deviceKey } from './paths'

/** Hora atual, atualizada a cada minuto ("em 25 min", virada do dia). */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

/** true enquanto a tela bate com a consulta, ex.: '(min-width: 1024px)' para o computador. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback((notify: () => void) => {
    const media = window.matchMedia(query)
    media.addEventListener('change', notify)
    return () => media.removeEventListener('change', notify)
  }, [query])
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false)
}

/** Espera a pessoa parar de digitar (300 ms por padrão). */
export function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return debounced
}

const RECENT_KEY = 'recentClients'

/** Últimas clientes agendadas neste aparelho (para a busca do novo agendamento). */
export function readRecentClients(): string[] {
  try {
    const raw = localStorage.getItem(deviceKey(RECENT_KEY))
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function rememberRecentClient(id: string) {
  try {
    const list = [id, ...readRecentClients().filter(x => x !== id)].slice(0, 8)
    localStorage.setItem(deviceKey(RECENT_KEY), JSON.stringify(list))
  } catch { /* sem localStorage: ignora */ }
}
