// Testes de tela: o app de verdade, no navegador, com o Firebase do emulador e dados fictícios.
// Rode com "npm run telas" (pede o Java 21, como os testes das regras).
import { defineConfig, devices } from '@playwright/test'

// O mesmo fuso das profissionais, para os dados de exemplo caírem nos horários certos
process.env.TZ = 'America/Sao_Paulo'

const PORT = 4173

export default defineConfig({
  testDir: '.',
  testMatch: '*.tela.mjs',
  globalSetup: './preparar.mjs',
  // Os testes mexem no mesmo espaço: um de cada vez, na ordem
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'relatorio' }]] : 'list',
  outputDir: 'resultados',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // O celular mais estreito que o app atende
    ...devices['Pixel 5'],
    viewport: { width: 360, height: 780 },
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    // Sem animação: o axe não mede o contraste no meio de um fade-in
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Opcional: um Chromium já instalado no computador (CHROMIUM_PATH), em vez do baixado pelo Playwright
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: {
    command: 'npm --prefix ../frontend run build && node telas/servir.mjs',
    cwd: '..',
    url: `http://127.0.0.1:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 240_000,
    env: {
      PORT: String(PORT),
      NEXT_PUBLIC_FIREBASE_EMULATOR: '1',
      NEXT_PUBLIC_FIREBASE_API_KEY: 'chave-do-emulador',
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'demo-blush.firebaseapp.com',
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-blush',
      NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: 'demo-blush.appspot.com',
      NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '0',
      NEXT_PUBLIC_FIREBASE_APP_ID: 'demo-blush',
      NEXT_TELEMETRY_DISABLED: '1',
      NEXT_PUBLIC_PAGES_URL: 'https://paginas.exemplo',
    },
  },
})
