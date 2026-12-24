import { browserAsksForStorage, shouldAskPersist } from '@/lib/domain/persistStorage'

/**
 * Pede ao navegador para não apagar os dados do app (cópia local e fila do que foi salvo
 * sem internet) quando faltar espaço. Uma vez por abertura; se não der, o app segue igual.
 */
export async function keepLocalData(): Promise<void> {
  try {
    const storage = navigator.storage
    if (!storage?.persist || !storage.persisted) return
    const installed = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true
    const env = { supported: true, persisted: await storage.persisted(), installed, asksUser: browserAsksForStorage(navigator.userAgent) }
    if (shouldAskPersist(env)) await storage.persist()
  } catch {
    // Navegador antigo ou modo anônimo: os dados continuam no aparelho como antes
  }
}
