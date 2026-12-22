/**
 * Único lugar que monta os caminhos do Firestore dentro do espaço da conta.
 *
 * O espaço é definido uma vez por carregamento da página, antes de qualquer tela abrir
 * (ver useTenantAccess). Para abrir outro espaço, a página recarrega: assim nenhuma
 * leitura ou gravação que já começou termina no espaço errado.
 */
import { collection, doc, type CollectionReference, type DocumentData, type DocumentReference } from 'firebase/firestore'
import { db } from './firebase'
import { tenantPath, tenantStorageKey, type TenantCollection } from './domain/tenant'

let activeTenant: string | null = null

/** Devolve false se a página já abriu outro espaço (é preciso recarregar). */
export function openTenant(tenantId: string): boolean {
  if (activeTenant !== null && activeTenant !== tenantId) return false
  activeTenant = tenantId
  return true
}

export function currentTenant(): string {
  if (activeTenant === null) throw new Error('Nenhum espaço aberto')
  return activeTenant
}

export function tenantCol(name: TenantCollection): CollectionReference<DocumentData> {
  return collection(db, tenantPath(currentTenant(), name))
}

export function tenantDoc(name: TenantCollection, id: string): DocumentReference<DocumentData> {
  return doc(db, tenantPath(currentTenant(), name, id))
}

/** Cadastro de uma conta: espaço, vencimento e último acesso (fora do espaço). */
export function userDoc(uid: string): DocumentReference<DocumentData> {
  return doc(db, 'users', uid)
}

/** Documento do próprio espaço: nome e tipo. */
export function tenantRoot(): DocumentReference<DocumentData> {
  return doc(db, 'tenants', currentTenant())
}

export function deviceKey(name: string): string {
  return tenantStorageKey(currentTenant(), name)
}
