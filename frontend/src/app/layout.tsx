import type { Metadata, Viewport } from 'next'
import { Figtree, Fraunces } from 'next/font/google'
import './globals.css'
import { Providers } from './providers'
import { PLATFORM_NAME, PLATFORM_TAGLINE } from '@/lib/brand'
import { staleReloadScript } from '@/lib/staleReload'
import { themeScript } from '@/lib/theme'

// Fontes baixadas no build e servidas pelo próprio app (sem @import do Google na abertura)
const ui = Figtree({ subsets: ['latin'], display: 'swap', variable: '--font-ui' })
// Títulos: só o peso usado (600), sem o eixo de tamanho óptico. O arquivo variável pesava 67 KB
const display = Fraunces({ subsets: ['latin'], display: 'swap', variable: '--font-display', weight: '600' })

export const metadata: Metadata = {
  title: `${PLATFORM_NAME} · ${PLATFORM_TAGLINE}`,
  description: PLATFORM_TAGLINE,
  applicationName: PLATFORM_NAME,
  appleWebApp: { capable: true, title: PLATFORM_NAME, statusBarStyle: 'default' },
  icons: {
    icon: [
      { url: '/icons/icon.svg', type: 'image/svg+xml' },
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/icons/apple-touch-icon.png',
  },
  formatDetection: { telephone: false },
  // O app é a tela de entrar: quem procura o Blush no Google deve cair no site (meubrush.com.br)
  robots: { index: false, follow: false },
}

// Zoom liberado: sem maximumScale nem userScalable (os campos têm 16 px, então o iPhone não amplia sozinho)
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${ui.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        {/* Aplica o tema e a cor da barra do navegador antes da primeira pintura, sem piscar */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* Recarrega se faltar um arquivo da versão anterior logo depois de uma publicação */}
        <script dangerouslySetInnerHTML={{ __html: staleReloadScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
