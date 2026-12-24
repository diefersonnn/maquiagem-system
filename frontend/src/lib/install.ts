'use client'

/**
 * Oferta de instalação do Chrome e do Edge (beforeinstallprompt). Ela chega uma vez, logo que o app
 * abre: este módulo é importado pela área logada para guardar a oferta até a pessoa abrir
 * Ajustes › Instalar no celular.
 */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let offer: InstallPromptEvent | null = null
let installedNow = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach(fn => fn())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => {
    // Sem a faixa automática do navegador: o convite fica em Ajustes, na hora certa
    e.preventDefault()
    offer = e as InstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    offer = null
    installedNow = true
    notify()
  })
}

export function isInstalled(): boolean {
  if (typeof window === 'undefined') return false
  return installedNow
    || window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export const canPromptInstall = () => offer !== null

export function onInstallChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** Abre a janela de instalação. true se a pessoa aceitou. A oferta vale uma vez. */
export async function promptInstall(): Promise<boolean> {
  const current = offer
  if (!current) return false
  offer = null
  await current.prompt()
  const { outcome } = await current.userChoice
  notify()
  return outcome === 'accepted'
}
