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
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f7f2f4',
    theme_color: '#f7f2f4',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Agenda', url: '/schedule', icons: icon192 },
      { name: 'Fechar o dia', url: '/close-day', icons: icon192 },
      { name: 'Clientes', url: '/clients', icons: icon192 },
    ],
  }
}
