import { initializeApp, getApps, getApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import {
  connectFirestoreEmulator, getFirestore, initializeFirestore, memoryLocalCache, persistentLocalCache, persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore'
import { keepLocalData } from '@/lib/persistStorage'

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? 'placeholder',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? 'placeholder',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? 'placeholder',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? 'placeholder',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? 'placeholder',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? 'placeholder',
}

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp()

const emulator = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR === '1' && firebaseConfig.projectId.startsWith('demo-')

/**
 * App Check: cada pedido ao Firebase leva a prova de que veio deste app (Fraud Defense, o antigo reCAPTCHA
 * Enterprise, invisível e por pontuação; o reCAPTCHA v3 clássico não é mais aceito pelo Firebase).
 * Só liga com NEXT_PUBLIC_RECAPTCHA_SITE_KEY, no navegador e fora dos testes. Se a prova falhar, os pedidos seguem
 * sem ela: enquanto nada estiver em "Aplicar" no Console, o app funciona igual. O Firestore fica sempre só medindo,
 * porque os servidores da Cloudflare leem o Firestore sem a prova.
 */
const recaptchaKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY?.trim()
if (recaptchaKey && typeof window !== 'undefined' && !emulator) {
  try {
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(recaptchaKey), isTokenAutoRefreshEnabled: true })
  } catch {
    // Já ligado (recarga do módulo durante o desenvolvimento)
  }
}

/**
 * Cache local do Firestore no aparelho (IndexedDB): o app abre sem internet e, ao voltar
 * para uma tela em até 30 minutos, o Firebase só cobra o que mudou. Vale para várias abas.
 */
function createDb(): Firestore {
  try {
    return initializeFirestore(app, {
      localCache: typeof window === 'undefined'
        ? memoryLocalCache()
        : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    })
  } catch {
    // Já inicializado (recarga do módulo durante o desenvolvimento)
    return getFirestore(app)
  }
}

export const auth = getAuth(app)
/** Idioma dos e-mails de confirmação e de senha, e das páginas que os links abrem */
auth.languageCode = 'pt-BR'
export const db = createDb()

// A cópia local acima só vale se o navegador não apagar quando faltar espaço
if (typeof window !== 'undefined') void keepLocalData()

/**
 * Testes de tela: com NEXT_PUBLIC_FIREBASE_EMULATOR=1 e um projeto demo-, o app usa o emulador deste
 * computador. Projeto demo- não existe no Firebase, então nunca toca num banco de verdade.
 */
if (emulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9095', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8085)
}
export default app
