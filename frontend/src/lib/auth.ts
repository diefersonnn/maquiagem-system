'use client'

import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User as FirebaseUser } from 'firebase/auth'
import { clearIndexedDbPersistence, terminate } from 'firebase/firestore'
import { auth, db } from './firebase'

export async function login(email: string, password: string) {
  const cred = await signInWithEmailAndPassword(auth, email, password)
  return cred.user
}

/**
 * Sai da conta e apaga a cópia dos dados guardada neste aparelho (cache do Firestore),
 * para ninguém ver as clientes depois num celular ou computador emprestado.
 */
export async function logout() {
  await signOut(auth)
  try {
    await terminate(db)
    await clearIndexedDbPersistence(db)
  } catch {
    // Outra aba do app aberta: a cópia local some quando ela for fechada e a conta sair de novo
  }
  window.location.replace('/login')
}

export function onAuthChange(cb: (user: FirebaseUser | null) => void) {
  return onAuthStateChanged(auth, cb)
}
