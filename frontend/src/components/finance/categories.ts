/** Categorias usadas no Caixa e nas Compras (as mesmas das versões anteriores). */
export const INCOME_CATEGORIES = ['Atendimento', 'Venda', 'Outros']
export const EXPENSE_CATEGORIES = ['Material', 'Despesas fixas', 'Transporte', 'Marketing', 'Outros']
export const PURCHASE_CATEGORIES = ['Base', 'Corretivo', 'Pó', 'Blush', 'Batom', 'Sombra', 'Cílios', 'Primer', 'Iluminador', 'Outros']

/** Mantém na lista uma categoria antiga que não está mais entre as sugeridas. */
export function withCurrent(list: string[], current: string | null | undefined): string[] {
  return current && !list.includes(current) ? [...list, current] : list
}
