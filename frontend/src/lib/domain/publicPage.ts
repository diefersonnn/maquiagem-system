/**
 * Página pública de uma profissional: o que ela pode ter e o endereço. Regras puras.
 *
 * O servidor das páginas (pasta pagina/) também usa este arquivo: não importe nada aqui.
 */

export interface PageService {
  id: string
  name: string
  /** null: sem preço na página */
  price: number | null
}

export interface PublicPage {
  /** Endereço: "ana" vira ana.<domínio> */
  slug: string
  name: string
  city: string
  about: string
  /** WhatsApp com DDD, só números, ou vazio */
  phone: string
  /** Usuário do Instagram, sem @, ou vazio */
  instagram: string
  services: PageService[]
  /** Mostra os horários livres dos próximos dias (o app manda só dia e hora) */
  showTimes: boolean
  /** Pede ao Google para não mostrar a página na busca e a deixa fora do mapa das páginas. Ela continua abrindo pelo link */
  hideFromSearch: boolean
  /** A cliente pede o horário pela página (precisa dos horários livres); a profissional aceita no app */
  booking: boolean
}

export const PAGE_LIMITS = { slugMin: 3, slug: 30, name: 60, city: 60, about: 300, services: 60, serviceName: 100 } as const

/** Tamanho máximo da foto já reduzida, em bytes. */
export const PHOTO_MAX_BYTES = 300_000

/** Endereços que nenhuma profissional pode usar: são do sistema ou fariam uma página parecer oficial. */
export const RESERVED_SLUGS = [
  'admin', 'agenda', 'ajuda', 'api', 'app', 'asaas', 'assinatura', 'autoconfig', 'autodiscover', 'beta', 'blog', 'blush', 'cadastro', 'cdn',
  'cobranca', 'conta', 'contas', 'contato', 'dev', 'dns', 'email', 'entrar', 'fontes', 'ftp', 'help', 'imap', 'login', 'mail', 'ns1', 'ns2',
  'oficial', 'pagamento', 'pagamentos', 'pagar', 'pagina', 'paginas', 'painel', 'pix', 'pop', 'privacidade', 'seguranca', 'site', 'smtp',
  'status', 'suporte', 'support', 'termos', 'teste', 'testes', 'webmail', 'www',
]

/** Motivo para o endereço não servir, ou null. */
export function slugProblem(slug: string): string | null {
  if (slug.length < PAGE_LIMITS.slugMin || slug.length > PAGE_LIMITS.slug) {
    return `O endereço precisa ter de ${PAGE_LIMITS.slugMin} a ${PAGE_LIMITS.slug} letras.`
  }
  // Dois hifens seguidos ficam de fora: em endereços, "xn--" tem outro sentido
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return 'No endereço, use só letras sem acento, números e hífen.'
  if (RESERVED_SLUGS.includes(slug)) return 'Esse endereço é reservado. Escolha outro.'
  return null
}

/** "Ateliê da Ana" → "atelie-da-ana". Serve para sugerir e para corrigir o que é digitado. */
export function toSlug(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').slice(0, PAGE_LIMITS.slug).replace(/^-+|-+$/g, '')
}

const record = (value: unknown) => (typeof value === 'object' && value !== null ? value as Record<string, unknown> : {})
/** Texto numa linha só, sem espaços sobrando nem caracteres invisíveis de controle. */
const line = (value: unknown) => (typeof value === 'string' ? value.replace(/[\s\p{Cc}]+/gu, ' ').trim() : '')

function within(text: string, max: number, what: string): string {
  if (text.length > max) throw new Error(`Use até ${max} letras ${what}.`)
  return text
}

function cleanService(raw: unknown): PageService {
  const { id, name, price } = record(raw)
  const clean = within(line(name), PAGE_LIMITS.serviceName, 'no nome do serviço')
  if (typeof id !== 'string' || !id || id.length > 100 || !clean) throw new Error('Há um serviço sem nome.')
  return { id, name: clean, price: typeof price === 'number' && price > 0 && price < 1_000_000 ? price : null }
}

/** Confere tudo e devolve só os campos conhecidos. Lança erro com o motivo, para mostrar na tela. */
export function cleanPage(raw: unknown): PublicPage {
  const data = record(raw)
  const slug = typeof data.slug === 'string' ? data.slug : ''
  const problem = slugProblem(slug)
  if (problem) throw new Error(problem)

  const name = within(line(data.name), PAGE_LIMITS.name, 'no nome')
  if (!name) throw new Error('Informe o nome que aparece na página.')
  const phone = typeof data.phone === 'string' ? data.phone.replace(/\D/g, '') : ''
  if (phone && !/^\d{10,11}$/.test(phone)) throw new Error('Confira o WhatsApp, com DDD.')
  const instagram = typeof data.instagram === 'string' ? data.instagram.trim().replace(/^@/, '').toLowerCase() : ''
  if (instagram && !/^[a-z0-9._]{1,30}$/.test(instagram)) throw new Error('Confira o @ do Instagram.')
  if (!phone && !instagram) throw new Error('Informe o WhatsApp ou o Instagram, para as pessoas conseguirem falar com você.')
  const services = Array.isArray(data.services) ? data.services : []
  if (services.length > PAGE_LIMITS.services) throw new Error(`Escolha até ${PAGE_LIMITS.services} serviços.`)

  return {
    slug,
    name,
    city: within(line(data.city), PAGE_LIMITS.city, 'na cidade'),
    about: within(line(data.about), PAGE_LIMITS.about, 'na apresentação'),
    phone,
    instagram,
    services: services.map(cleanService),
    showTimes: data.showTimes === true,
    hideFromSearch: data.hideFromSearch === true,
    booking: data.showTimes === true && data.booking === true,
  }
}

/** A foto em base64, ou erro. É sempre JPEG: o app reduz e converte antes de enviar, e o local da foto some junto. */
export function cleanPhoto(photo: string): string {
  // Cada 4 letras guardam 3 bytes. "/9j/" é como todo JPEG começa
  if (!/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo) || photo.length % 4 !== 0) throw new Error('Não foi possível ler a foto. Escolha outra.')
  if (photo.length / 4 * 3 > PHOTO_MAX_BYTES) throw new Error('A foto ficou grande demais. Escolha outra.')
  return photo
}
