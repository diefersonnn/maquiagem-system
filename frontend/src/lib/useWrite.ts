'use client'

import { useCallback, useState } from 'react'
import { useToast } from '@/app/providers'
import { errorMessage } from './firestore'

export const QUEUED_MESSAGE = 'Sem internet agora: ficou salvo no aparelho e vai para a nuvem quando a conexão voltar.'

/**
 * Executa uma gravação disparada por um toque e avisa o resultado.
 * Devolve true se gravou (ou ficou na fila do aparelho, sem internet).
 */
export function useWrite() {
  const { addToast } = useToast()
  const [busy, setBusy] = useState<string | null>(null)

  const run = useCallback(async (key: string, action: () => Promise<'saved' | 'queued'>, done: string): Promise<boolean> => {
    setBusy(key)
    try {
      const result = await action()
      if (result === 'queued') addToast('info', QUEUED_MESSAGE)
      else addToast('success', done)
      return true
    } catch (err) {
      addToast('error', errorMessage(err))
      return false
    } finally {
      setBusy(null)
    }
  }, [addToast])

  return { busy, run }
}
