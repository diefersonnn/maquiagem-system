/**
 * Armazenamento persistente: sem ele, o navegador pode apagar a cópia local do Firestore
 * (e o que foi salvo sem internet e ainda não subiu) quando o celular fica sem espaço.
 *
 * O Chrome e o Edge decidem sozinhos, sem perguntar nada, e concedem ao app instalado.
 * O Safari também não pergunta. O Firefox abre uma janela de permissão: lá, só pedimos
 * com o app instalado na tela inicial, onde faz sentido.
 */
export interface StorageEnv {
  /** navigator.storage.persist existe */
  supported: boolean
  /** Já concedido antes */
  persisted: boolean
  /** Aberto como app instalado (display-mode standalone) */
  installed: boolean
  /** Navegador que mostra uma janela ao pedir (Firefox) */
  asksUser: boolean
}

export function shouldAskPersist(env: StorageEnv): boolean {
  if (!env.supported || env.persisted) return false
  return !env.asksUser || env.installed
}

/** Firefox é o único que abre janela de permissão para persist(). */
export function browserAsksForStorage(userAgent: string): boolean {
  return /Firefox\//.test(userAgent) && !/Seamonkey\//.test(userAgent)
}
