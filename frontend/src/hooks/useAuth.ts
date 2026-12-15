'use client'

import { useEffect, useState } from 'react'
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { login as firebaseLogin, logout as firebaseLogout } from '@/lib/auth'

/** Disparado depois de trocar o nome em Ajustes › Perfil (o Firebase não avisa sozinho). */
export const PROFILE_EVENT = 'blush:profile'

/** Nome em users/{uid}, para contas criadas à mão no Console, que não têm nome no Authentication. */
let profileName = ''
export function setProfileName(name: unknown) {
  profileName = typeof name === 'string' ? name.trim() : ''
}

function toUser(fbUser: FirebaseUser | null) {
  return fbUser ? { name: fbUser.displayName || profileName || fbUser.email?.split('@')[0] || '', email: fbUser.email || '' } : null
}

export function useAuth() {
  const [user, setUser] = useState<{ name: string; email: string } | null>(() => toUser(auth.currentUser))
  const [loading, setLoading] = useState(!auth.currentUser)

  useEffect(() => onAuthStateChanged(auth, fbUser => {
    setUser(toUser(fbUser))
    setLoading(false)
  }), [])

  useEffect(() => {
    const refresh = () => setUser(toUser(auth.currentUser))
    window.addEventListener(PROFILE_EVENT, refresh)
    return () => window.removeEventListener(PROFILE_EVENT, refresh)
  }, [])

  const login = async (email: string, password: string) => {
    const fbUser = await firebaseLogin(email, password)
    setUser(toUser(fbUser))
    return fbUser
  }

  return { user, loading, login, logout: firebaseLogout }
}
