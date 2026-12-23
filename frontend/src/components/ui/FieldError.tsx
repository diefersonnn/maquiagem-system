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
