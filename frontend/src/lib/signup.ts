'use client'

/**
 * Cadastro de profissionais: criar a conta, confirmar o e-mail, enviar o pedido e analisar.
 *
 * O pedido (signupRequests/{uid}) só pode ser gravado depois que o e-mail é confirmado. Até lá,
 * o que a pessoa preencheu fica guardado neste aparelho, sem a senha.
 */
import { useEffect, useState } from 'react'
import { createUserWithEmailAndPassword, updateProfile, type User } from 'firebase/auth'
import {
  doc, onSnapshot, runTransaction, serverTimestamp,
  type DocumentData, type DocumentSnapshot, type FirestoreError,
} from 'firebase/firestore'
import { sendVerification } from './auth'
import { auth, db } from './firebase'
import { toDate } from './firestore'
import { readFresh } from './fresh'
import { serverUrl } from './server'
import { trialEnd } from './domain/subscription'
import { readSignupDraft, toSignupRequest, type SignupData, type SignupRequest, type SignupStatus } from './domain/signup'

/** Número que recebe os avisos de cadastro. Sem ele, os botões de WhatsApp do suporte não aparecem. */
export const SUPPORT_WHATSAPP = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP ?? ''

/** Pedidos lidos de cada vez na fila do suporte. */
export const SIGNUP_QUEUE_SIZE = 50

const draftKey = (uid: string) => `blush:cadastro:${uid}`

export function savedSignupDraft(uid: string): SignupData | null {
  try { return readSignupDraft(localStorage.getItem(draftKey(uid))) } catch { return null }
}

function saveSignupDraft(uid: string, data: SignupData) {
  try { localStorage.setItem(draftKey(uid), JSON.stringify(data)) } catch { /* sem localStorage: a tela pede de novo */ }
}

function forgetSignupDraft(uid: string) {
  try { localStorage.removeItem(draftKey(uid)) } catch { /* segue */ }
}

export async function createAccount(data: SignupData, email: string, password: string) {
  const { user } = await createUserWithEmailAndPassword(auth, email, password)
  saveSignupDraft(user.uid, data)
  // A conta já existe: se um destes falhar, a tela seguinte resolve ("Enviar de novo")
  await Promise.allSettled([updateProfile(user, { displayName: data.nome }), sendVerification(user)])
}

export async function sendSignupRequest(user: User, data: SignupData) {
  // As regras leem "e-mail confirmado" do token, e o antigo ainda diz que não
  await user.getIdToken(true)
  // Transação para falhar sem internet, em vez de ficar na fila do aparelho
  await runTransaction(db, async tx => {
    tx.set(doc(db, 'signupRequests', user.uid), { ...data, email: user.email, status: 'pendente', createdAt: serverTimestamp() })
  })
  forgetSignupDraft(user.uid)
  notifyOwner(user)
}

const NOTICE_URL = serverUrl(process.env.NEXT_PUBLIC_BILLING_URL)

/**
 * Pede ao servidor (cobranca/cadastro.mjs) o e-mail de aviso para o dono. Não espera a resposta:
 * se falhar, o pedido já está na fila do suporte do mesmo jeito.
 */
function notifyOwner(user: User) {
  if (!NOTICE_URL) return
  user.getIdToken()
    .then(token => fetch(`${NOTICE_URL}/cadastro`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, keepalive: true }))
    .catch(() => { /* sem aviso: o suporte vê o pedido na primeira tela */ })
}

function fromSnap(snap: DocumentSnapshot<DocumentData>): SignupRequest | null {
  const data = snap.data()
  return data ? toSignupRequest(snap.id, data, toDate(data.createdAt)) : null
}

interface OwnRequest {
  /** undefined = carregando; null = o servidor confirmou que não há pedido */
  request: SignupRequest | null | undefined
  error: FirestoreError | null
}

/** Pedido da própria conta, ao vivo. */
export function useSignupRequest(uid: string): OwnRequest {
  const [state, setState] = useState<OwnRequest>({ request: undefined, error: null })
  useEffect(() => onSnapshot(
    doc(db, 'signupRequests', uid),
    { includeMetadataChanges: true },
    snap => {
      if (!snap.exists() && snap.metadata.fromCache) return
      setState({ request: fromSnap(snap), error: null })
    },
    error => setState({ request: undefined, error }),
  ), [uid])
  return state
}

// ─── Fila do suporte ─────────────────────────────────────────────────────────

/** Os mais antigos primeiro. Sempre do servidor: um pedido já analisado não volta para a fila, e sem internet dá erro. */
export async function loadSignupRequests(status: SignupStatus): Promise<SignupRequest[]> {
  const docs = await readFresh('signupRequests', { field: 'status', value: status, max: SIGNUP_QUEUE_SIZE })
  return docs
    .map(d => toSignupRequest(d.id, d.data, toDate(d.data.createdAt)))
    .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0))
}

const review = (status: SignupStatus, uid: string) => ({ status, reviewedBy: uid, reviewedAt: serverTimestamp() })

/**
 * Cria o espaço vazio, libera a conta com o teste grátis e fecha o pedido, tudo ou nada (as regras
 * exigem os três juntos). Devolve até quando vai o teste.
 */
export async function approveSignup(request: SignupRequest, reviewerUid: string): Promise<Date> {
  const paidUntil = trialEnd(new Date())
  await runTransaction(db, async tx => {
    tx.set(doc(db, 'tenants', request.id), { name: request.negocio, type: request.type, createdAt: serverTimestamp() })
    tx.set(doc(db, 'users', request.id), { role: 'admin', tenantId: request.id, nome: request.nome, email: request.email, pagoAte: paidUntil })
    tx.update(doc(db, 'signupRequests', request.id), review('aprovado', reviewerUid))
  })
  return paidUntil
}

export async function refuseSignup(request: SignupRequest, reviewerUid: string) {
  await runTransaction(db, async tx => {
    tx.update(doc(db, 'signupRequests', request.id), review('recusado', reviewerUid))
  })
}
