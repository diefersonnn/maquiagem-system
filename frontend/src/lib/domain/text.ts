/** Textos: plural, maiúscula inicial, busca sem acento. Funções puras. */

/** plural(1, 'atendimento', 'atendimentos') → "1 atendimento" */
export function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('pt-BR')} ${Math.abs(n) === 1 ? one : many}`
}

export function capitalize(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1) : text
}

/** "Débora" e "debora" viram a mesma coisa na busca. */
export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

export function onlyDigits(text: string): string {
  return text.replace(/\D/g, '')
}

/** "Ana Paula Souza" → "AS" */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const first = parts[0].charAt(0)
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : ''
  return (first + last).toLocaleUpperCase('pt-BR')
}

export function firstWord(text: string): string {
  return text.trim().split(/\s+/)[0] ?? ''
}
