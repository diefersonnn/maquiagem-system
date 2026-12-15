/** Categorias do Caixa (as mesmas das versões anteriores). As de Compras mudam com o tipo do espaço. */
export const INCOME_CATEGORIES = ['Atendimento', 'Venda', 'Outros']
export const EXPENSE_CATEGORIES = ['Material', 'Despesas fixas', 'Transporte', 'Marketing', 'Outros']

/** Mantém na lista uma categoria antiga que não está mais entre as sugeridas. */
export function withCurrent(list: string[], current: string | null | undefined): string[] {
  return current && !list.includes(current) ? [...list, current] : list
}
