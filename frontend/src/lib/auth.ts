'use client'

import {
  onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut,
  type ActionCodeSettings, type User as FirebaseUser,
} from 'firebase/auth'
import { clearIndexedDbPersistence, terminate } from 'firebase/firestore'
import { auth, db } from './firebase'

export async function login(email: string, password: string) {
  const cred = await signInWithEmailAndPassword(auth, email, password)
  return cred.user
}

const errorCode = (err: unknown) => (err as { code?: string } | null)?.code

/** Erros do Firebase Authentication em português. Os do próprio app já vêm prontos. */
export function authErrorMessage(err: unknown, fallback: string): string {
  switch (errorCode(err)) {
    case 'auth/too-many-requests': return 'Muitas tentativas. Tente de novo mais tarde.'
    case 'auth/network-request-failed': return 'Sem internet. Verifique a conexão e tente de novo.'
    case 'auth/invalid-email': return 'Confira o e-mail'
    case 'auth/email-already-in-use': return 'Já existe uma conta com este e-mail. Entre, ou use "Esqueci minha senha".'
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements': return 'Escolha uma senha mais forte'
    case 'auth/admin-restricted-operation':
    case 'auth/operation-not-allowed': return 'O cadastro está fechado no momento'
    case undefined: return err instanceof Error && err.message ? err.message : fallback
    default: return fallback
  }
}

/** Com o botão que volta para o app. Se o domínio não estiver autorizado no Console, o e-mail vai sem ele. */
async function withReturnLink(send: (settings?: ActionCodeSettings) => Promise<void>) {
  try {
    await send({ url: `${window.location.origin}/dashboard` })
  } catch (err) {
    if (errorCode(err) !== 'auth/unauthorized-continue-uri') throw err
    await send()
  }
}

export function sendVerification(user: FirebaseUser) {
  return withReturnLink(settings => sendEmailVerification(user, settings))
}

/** Termina igual, exista ou não a conta: assim ninguém descobre quem tem cadastro. */
export async function sendPasswordReset(email: string) {
  try {
    await withReturnLink(settings => sendPasswordResetEmail(auth, email, settings))
  } catch (err) {
    if (errorCode(err) !== 'auth/user-not-found') throw err
  }
}

/** Pergunta ao servidor se a pessoa já abriu o link do e-mail. */
export async function checkEmailVerified(): Promise<boolean> {
  await auth.currentUser?.reload()
  return auth.currentUser?.emailVerified ?? false
}

/**
 * Apaga a cópia dos dados guardada neste aparelho (cache do Firestore). Depois disso o banco
 * não responde mais nesta página: é preciso recarregar.
 */
export async function clearDeviceCopy() {
  try {
    await terminate(db)
    await clearIndexedDbPersistence(db)
  } catch {
    // Outra aba do app aberta: a cópia local some quando ela for fechada e a conta sair de novo
  }
}

/** Sai da conta e apaga a cópia local, para ninguém ver as clientes depois num aparelho emprestado. */
export async function logout() {
  await signOut(auth)
  await clearDeviceCopy()
  window.location.replace('/login')
}

export function onAuthChange(cb: (user: FirebaseUser | null) => void) {
  return onAuthStateChanged(auth, cb)
}
