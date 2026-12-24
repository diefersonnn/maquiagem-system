import type { MetadataRoute } from 'next'
import { PLATFORM_NAME, PLATFORM_TAGLINE } from '@/lib/brand'

const icon192 = [{ src: '/icons/icon-192.png', sizes: '192x192' }]

// Gerado uma vez no build (site estático)
export const dynamic = 'force-static'

/** Dados do app instalado na tela inicial (vira /manifest.webmanifest no build). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${PLATFORM_NAME} · ${PLATFORM_TAGLINE}`,
    short_name: PLATFORM_NAME,
    description: PLATFORM_TAGLINE,
    lang: 'pt-BR',
    dir: 'ltr',
    // Identidade fixa do app instalado, mesmo se o endereço de abertura mudar um dia
    id: '/dashboard',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#f7f2f4',
    theme_color: '#f7f2f4',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    // Janela de instalação completa no Android e no computador (com imagens das telas)
    screenshots: [
      { src: '/telas/hoje-celular.png', sizes: '720x1560', type: 'image/png', form_factor: 'narrow', label: 'Hoje: atendimentos do dia e quanto entra' },
      { src: '/telas/agenda-celular.png', sizes: '720x1560', type: 'image/png', form_factor: 'narrow', label: 'Agenda da semana e do dia' },
      { src: '/telas/agenda-computador.png', sizes: '1366x768', type: 'image/png', form_factor: 'wide', label: 'A semana em grade no computador' },
    ],
    shortcuts: [
      { name: 'Agenda', url: '/schedule', icons: icon192 },
      { name: 'Fechar o dia', url: '/close-day', icons: icon192 },
      { name: 'Clientes', url: '/clients', icons: icon192 },
    ],
  }
}
