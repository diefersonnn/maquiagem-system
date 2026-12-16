/** Chamadas aos dois servidores pequenos da Cloudflare (pastas cobranca/ e pagina/). */
import { auth } from './firebase'

/** Endereço vindo de uma variável de build, sem barra no fim. Vazio = servidor não configurado. */
export const serverUrl = (value: string | undefined) => (value ?? '').trim().replace(/\/+$/, '')

/** Manda o login da pessoa, e o servidor confere quem é. Se ele recusar, o erro traz o motivo, para mostrar na tela. */
export async function callServer<T>(url: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE', body?: object): Promise<T> {
  const token = await auth.currentUser?.getIdToken()
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
  }).catch(() => { throw new Error('O servidor não respondeu. Verifique a internet e tente de novo.') })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new Error(data?.erro ?? 'O servidor não respondeu. Tente de novo daqui a pouco.')
  return data
}
