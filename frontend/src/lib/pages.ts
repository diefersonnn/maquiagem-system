/** Conversa com o servidor das páginas públicas (pasta pagina/). */
import { PLATFORM_NAME } from './brand'
import { currentTenant } from './paths'
import { callServer, serverUrl } from './server'
import { cleanPhoto, PHOTO_MAX_BYTES, type PublicPage } from './domain/publicPage'
import { renderPage } from './domain/publicPageHtml'
import type { BookingRequest } from './domain/booking'

const PAGES_URL = serverUrl(process.env.NEXT_PUBLIC_PAGES_URL)

/** Sem o endereço do servidor, Ajustes › Minha página não aparece. */
export const hasPages = PAGES_URL !== ''

export interface SavedPage extends PublicPage {
  online: boolean
  /** Em base64, ou null */
  photo: string | null
}

export interface PageState {
  /** null: o espaço nunca publicou */
  pagina: SavedPage | null
  /** Como ficam os endereços: "https://{}.exemplo.com.br" */
  molde: string
}

const call = (method: 'GET' | 'PUT' | 'DELETE', body?: object) =>
  callServer<PageState>(`${PAGES_URL}/api/pagina?espaco=${encodeURIComponent(currentTenant())}`, method, body)

export const loadPage = () => call('GET')
export const publishPage = (page: PublicPage, photo: string | null) => call('PUT', { ...page, photo })
/** Troca os horários livres que a página mostra (só dia e hora). */
export const sendFreeTimes = (times: string[]) =>
  callServer<{ horarios: number }>(`${PAGES_URL}/api/horarios?espaco=${encodeURIComponent(currentTenant())}`, 'PUT', { horarios: times })
/** Pedidos de horário feitos pela página, esperando resposta. */
export const loadRequests = () =>
  callServer<{ pedidos: BookingRequest[] }>(`${PAGES_URL}/api/pedidos?espaco=${encodeURIComponent(currentTenant())}`, 'GET')
/** Apaga o pedido respondido (depois de aceitar e criar o atendimento, ou de recusar). */
export const removeRequest = (id: string) =>
  callServer<{ pedidos: BookingRequest[] }>(`${PAGES_URL}/api/pedidos?espaco=${encodeURIComponent(currentTenant())}&id=${encodeURIComponent(id)}`, 'DELETE')
/** Guarda a página e o endereço, para publicar de novo depois. */
export const takePageOffline = () => call('DELETE')

export const photoSrc = (photo: string | null) => (photo ? `data:image/jpeg;base64,${photo}` : '')

/** A página como vai ficar, montada no aparelho. */
export const previewHtml = (page: PublicPage, photo: string | null) =>
  renderPage(page, { platform: PLATFORM_NAME, platformUrl: '', url: '', photo: photoSrc(photo), assets: PAGES_URL })

const PHOTO_MAX_SIDE = 900

/** Reduz a foto no aparelho e devolve em base64. Redesenhar também tira o local e a data que o celular guarda nela. */
export async function readPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode().catch(() => { throw new Error('Não foi possível abrir essa foto. Escolha outra.') })
    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.naturalWidth * scale)
    canvas.height = Math.round(image.naturalHeight * scale)
    const draw = canvas.getContext('2d')
    if (!draw) throw new Error('Não foi possível ler a foto. Tente de novo.')
    draw.fillStyle = '#fff' // fundo das imagens transparentes
    draw.fillRect(0, 0, canvas.width, canvas.height)
    draw.drawImage(image, 0, 0, canvas.width, canvas.height)
    const [small, smaller] = [0.82, 0.6].map(quality => canvas.toDataURL('image/jpeg', quality).split(',')[1])
    return cleanPhoto(small.length / 4 * 3 <= PHOTO_MAX_BYTES ? small : smaller)
  } finally {
    URL.revokeObjectURL(url)
  }
}
