/** Avisos no celular: inscreve este aparelho no servidor das páginas (ver pagina/push.mjs). */
import { PLATFORM_NAME } from './brand'
import { hasPages } from './pages'
import { callServer, serverUrl } from './server'

const URL_BASE = `${serverUrl(process.env.NEXT_PUBLIC_PAGES_URL)}/api/avisos`
/** O último envio da contagem, para mandar só quando muda. */
const COUNTS_KEY = 'blush:avisos:contagem'

export type NoticeSupport =
  /** Pode ligar */
  | 'ok'
  /** iPhone ou iPad fora da tela de início: o Safari só avisa o app instalado (iOS 16.4 ou mais novo) */
  | 'install'
  /** Navegador sem avisos */
  | 'none'
  /** A pessoa bloqueou os avisos deste site no navegador */
  | 'blocked'

const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const installed = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export function noticeSupport(): NoticeSupport {
  if (!hasPages || typeof window === 'undefined') return 'none'
  const capable = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (isApple() && !installed()) return 'install'
  if (!capable) return 'none'
  return Notification.permission === 'denied' ? 'blocked' : 'ok'
}

async function registration() {
  return navigator.serviceWorker.getRegistration('/')
}

/** A inscrição deste aparelho, se os avisos estão ligados nele. Não usa a internet. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (noticeSupport() !== 'ok') return null
  return (await (await registration())?.pushManager.getSubscription()) ?? null
}

const fromB64url = (value: string) => {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(b64 + '='.repeat((4 - b64.length % 4) % 4)), c => c.charCodeAt(0))
}

/** Pede a permissão, inscreve o aparelho e o servidor manda um aviso de teste. */
export async function turnOnNotices(): Promise<void> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error(permission === 'denied'
      ? `Os avisos estão bloqueados para o ${PLATFORM_NAME} neste aparelho. Libere nas configurações do navegador e tente de novo.`
      : 'Sem a permissão, os avisos não chegam. Toque de novo e escolha Permitir.')
  }
  const reg = await registration()
  if (!reg) throw new Error('Abra o app de novo com internet e tente outra vez.')
  const { chave } = await callServer<{ chave: string }>(URL_BASE, 'GET')
  let sub = await reg.pushManager.getSubscription()
  // Inscrição feita com outra chave não recebe: refaz
  if (sub && new Uint8Array(sub.options.applicationServerKey ?? new ArrayBuffer(0)).toString() !== fromB64url(chave).toString()) {
    await sub.unsubscribe()
    sub = null
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64url(chave) })
  await callServer(URL_BASE, 'POST', { inscricao: sub.toJSON() })
  localStorage.removeItem(COUNTS_KEY)
}

export async function turnOffNotices(): Promise<void> {
  const sub = await currentSubscription()
  if (!sub) return
  await callServer(`${URL_BASE}?endereco=${encodeURIComponent(sub.endpoint)}`, 'DELETE')
  await sub.unsubscribe()
}

/** Manda quantas clientes sem confirmar há em cada dia (só números). */
export async function sendCounts(counts: Record<string, number>, space: string): Promise<void> {
  const key = `${space}:${JSON.stringify(counts)}`
  if (localStorage.getItem(COUNTS_KEY) === key) return
  await callServer(URL_BASE, 'PUT', { contagem: counts })
  localStorage.setItem(COUNTS_KEY, key)
}

/** Número no ícone do app (onde o aparelho mostra). 0 tira. */
export function setBadge(count: number): void {
  const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
  const done = count > 0 ? nav.setAppBadge?.(count) : nav.clearAppBadge?.()
  done?.catch(() => { /* sem permissão de avisos, o aparelho não mostra */ })
}
