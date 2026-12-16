'use client'

/**
 * Modo suporte: escolher um espaço, registrar a entrada e sair dele. E cuidar das assinaturas.
 *
 * O espaço escolhido fica só nesta aba (sessionStorage). Entrar e sair recarregam a página,
 * porque o espaço é definido uma vez por carregamento (ver paths.ts).
 */
import {
  collection, deleteField, doc, getDocsFromServer, limit, orderBy, query, runTransaction, serverTimestamp, waitForPendingWrites,
  type DocumentData, type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { clearDeviceCopy } from './auth'
import { db } from './firebase'
import { toDate } from './firestore'
import { tenantRoot } from './paths'
import type { Subscription } from './domain/subscription'
import { readSupportChoice, supportSpaces, type SupportChoice, type SupportSpace } from './domain/support'

const KEY = 'blush:suporte'

/** Quantas entradas aparecem em Ajustes › Acessos do suporte. */
export const SUPPORT_LOG_SIZE = 20

export function savedSupportChoice(uid: string): SupportChoice | null {
  try { return readSupportChoice(sessionStorage.getItem(KEY), uid, Date.now()) } catch { return null }
}

export function forgetSupportChoice() {
  try { sessionStorage.removeItem(KEY) } catch { /* sem sessionStorage, nada ficou guardado */ }
}

/** Sempre do servidor: sem internet dá erro, em vez de uma lista vazia. */
export async function loadSupportSpaces(): Promise<SupportSpace[]> {
  const [tenants, users] = await Promise.all(
    ['tenants', 'users'].map(async name => (await getDocsFromServer(collection(db, name))).docs.map(d => ({ id: d.id, data: d.data() }))),
  )
  return supportSpaces(tenants, users.map(u => ({ ...u, data: { ...u.data, pagoAte: toDate(u.data.pagoAte) } })))
}

/** Muda o vencimento (null = não vence) e o preço combinado (null = preço normal). É uma transação para falhar sem internet. */
export async function saveSubscription(ownerUid: string, { paidUntil, monthlyPrice }: Pick<Subscription, 'paidUntil' | 'monthlyPrice'>) {
  await runTransaction(db, async tx => {
    tx.update(doc(db, 'users', ownerUid), { pagoAte: paidUntil ?? deleteField(), precoMensal: monthlyPrice ?? deleteField() })
  })
}

/**
 * Registra a entrada no histórico do espaço e só depois abre. As regras liberam os dados apenas
 * com esse registro. É uma transação para falhar sem internet, em vez de ficar na fila do aparelho.
 */
export async function enterTenant(uid: string, name: string, tenantId: string) {
  if (!name.trim()) throw new Error('Falta o campo "nome" no cadastro desta conta de suporte (users, no Firebase Console).')
  const at = Date.now()
  await runTransaction(db, async tx => {
    const log = doc(collection(db, 'tenants', tenantId, 'supportLog'))
    tx.set(log, { uid, nome: name, at: serverTimestamp() })
    tx.set(doc(db, 'tenants', tenantId, 'supportAccess', uid), { at: serverTimestamp(), logId: log.id })
  })
  sessionStorage.setItem(KEY, JSON.stringify({ uid, tenantId, at } satisfies SupportChoice))
  window.location.replace('/dashboard')
}

/** Volta para a escolha de espaço e apaga a cópia dos dados deste aparelho. */
export async function leaveTenant(ms = 5000) {
  const sent = await Promise.race([
    waitForPendingWrites(db).then(() => true),
    new Promise<boolean>(resolve => setTimeout(() => resolve(false), ms)),
  ])
  if (!sent) throw new Error('Ainda há alterações subindo para a nuvem. Verifique a internet e tente de novo.')
  forgetSupportChoice()
  await clearDeviceCopy()
  window.location.replace('/dashboard')
}

export interface SupportEntry {
  id: string
  name: string
  at: Date
}

export function toSupportEntry(snap: QueryDocumentSnapshot<DocumentData>): SupportEntry | null {
  const d = snap.data()
  const at = toDate(d.at)
  return at && { id: snap.id, name: typeof d.nome === 'string' ? d.nome : 'Suporte', at }
}

export const supportLogQuery = () => query(collection(tenantRoot(), 'supportLog'), orderBy('at', 'desc'), limit(SUPPORT_LOG_SIZE))
