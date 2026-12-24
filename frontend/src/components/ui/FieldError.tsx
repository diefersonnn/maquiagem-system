'use client'

import { useCallback, useState } from 'react'
import { flushSync } from 'react-dom'

/** Erro de um campo, logo ao lado dele. O campo aponta para cá com `errorProps`. */
export function FieldError({ id, children }: { id: string; children?: string }) {
  if (!children) return null
  return <p id={`${id}-erro`} className="text-[15px] text-red-600 dark:text-red-400 mt-1.5">{children}</p>
}

/** O que o campo precisa para o leitor de tela dizer o erro junto com ele. */
export const errorProps = (id: string, error?: string) => ({
  'aria-invalid': !!error,
  'aria-describedby': error ? `${id}-erro` : undefined,
})

/** Leva a tela e o foco até o campo, com o rótulo e o erro à vista. */
export function focusField(field: HTMLElement | null | undefined) {
  field?.focus({ preventScroll: true })
  field?.scrollIntoView({ block: 'center' })
}

/**
 * Um erro de preenchimento por vez, preso ao campo pelo id: `fail` mostra o erro ao lado do campo,
 * marca o campo (aria-invalid, borda vermelha) e leva o foco até ele. Mexer no campo apaga o erro.
 * Erros que não são de um campo (do servidor, por exemplo) continuam no rodapé da folha.
 */
export function useFieldError() {
  const [error, setError] = useState<{ id: string; message: string } | null>(null)

  const fail = useCallback((id: string, message: string) => {
    flushSync(() => setError({ id, message }))
    focusField(document.getElementById(id))
  }, [])

  const clear = useCallback(() => setError(null), [])

  /** No contêiner do formulário: digitar no campo com erro apaga o erro. */
  const onEdit = useCallback((e: React.SyntheticEvent) => {
    const target = e.target as HTMLElement
    setError(current => (current && (target.id === current.id || target.closest(`[id="${current.id}"]`)) ? null : current))
  }, [])

  /** Para o campo: aria-invalid e a ligação com o texto do erro. */
  const props = (id: string) => errorProps(id, error?.id === id ? error.message : undefined)
  /** Texto do erro deste campo, para o <FieldError>. */
  const of = (id: string) => (error?.id === id ? error.message : undefined)

  return { fail, clear, onEdit, props, of }
}
