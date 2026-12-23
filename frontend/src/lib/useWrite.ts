'use client'

import { useCallback, useState } from 'react'
import { useToast, type ToastAction } from '@/app/providers'
import { errorMessage } from './firestore'

type Write = () => Promise<'saved' | 'queued'>

export const QUEUED_MESSAGE = 'Sem internet agora: ficou salvo no aparelho e vai para a nuvem quando a conexão voltar.'

/**
 * Executa uma gravação disparada por um toque e avisa o resultado.
 * Devolve true se gravou (ou ficou na fila do aparelho, sem internet). Com undo, o aviso traz "Desfazer".
 */
export function useWrite() {
  const { addToast } = useToast()
  const [busy, setBusy] = useState<string | null>(null)

  const run = useCallback((key: string, action: Write, done: string, undo?: { action: Write; done: string }): Promise<boolean> => {
    const write = async (step: string, send: Write, message: string, toastAction?: ToastAction) => {
      setBusy(step)
      try {
        const result = await send()
        // Na fila do aparelho não há Desfazer: uma segunda gravação na fila só confundiria
        if (result === 'queued') addToast('info', QUEUED_MESSAGE)
        else addToast('success', message, toastAction)
        return true
      } catch (err) {
        addToast('error', errorMessage(err))
        return false
      } finally {
        setBusy(null)
      }
    }
    return write(key, action, done, undo && { label: 'Desfazer', onPress: () => { write('undo', undo.action, undo.done) } })
  }, [addToast])

  return { busy, run }
}
