'use client'

import { useEffect, useState } from 'react'
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { FileText } from 'lucide-react'
import { db } from '@/lib/firebase'
import { userDoc } from '@/lib/paths'
import { hasSite, PRIVACY_URL, TERMS_URL } from '@/lib/site'
import { TERMS_VERSION, termsDate, termsOutdated } from '@/lib/domain/terms'

// Lido neste aparelho: a faixa some mesmo sem internet, ou se o banco ainda recusar a gravação
const readKey = (uid: string) => `blush-termos-lidos:${uid}`

function readHere(uid: string): boolean {
  try {
    return localStorage.getItem(readKey(uid)) === TERMS_VERSION
  } catch {
    return false
  }
}

/** Grava em users/{uid} a versão lida, com a hora do servidor. Recusado ou sem internet, tenta na próxima vez. */
function saveTerms(uid: string, version: string) {
  updateDoc(userDoc(uid), { termos: version, termosEm: serverTimestamp() }).catch(() => { /* fica para a próxima vez */ })
}

/**
 * Faixa no alto das telas quando os termos de uso ou a política mudaram depois do que a dona aceitou,
 * como a política promete. "Li e concordo" grava a versão nova no cadastro dela.
 */
export default function TermsNotice({ uid, accepted }: { uid: string; accepted: string | null }) {
  const outdated = hasSite && termsOutdated(accepted)
  // Contas antigas não têm a versão em users: vale a que ela aceitou no pedido de cadastro
  const [fromSignup, setFromSignup] = useState<string | null | undefined>(accepted ? null : undefined)
  const [hidden, setHidden] = useState(() => readHere(uid))

  useEffect(() => {
    if (!outdated || accepted || hidden) return
    let alive = true
    getDoc(doc(db, 'signupRequests', uid)).then(snap => {
      const version = snap.data()?.termos
      const valid = typeof version === 'string' ? version : null
      if (!alive) return
      setFromSignup(valid)
      // Guarda em users para não ler o pedido de novo
      if (valid) saveTerms(uid, valid)
    }, () => alive && setFromSignup(null))
    return () => { alive = false }
  }, [outdated, accepted, hidden, uid])

  if (!outdated || hidden || fromSignup === undefined || (fromSignup && !termsOutdated(fromSignup))) return null

  const agree = () => {
    try { localStorage.setItem(readKey(uid), TERMS_VERSION) } catch { /* só não lembra neste aparelho */ }
    saveTerms(uid, TERMS_VERSION)
    setHidden(true)
  }
  const link = 'underline font-semibold'

  return (
    <div role="status" className="mt-3 rounded-2xl bg-goldbg text-goldink px-4 py-3 flex items-start gap-3">
      <FileText size={20} className="shrink-0 mt-0.5" aria-hidden />
      <div className="flex-1 min-w-0">
        <p className="font-semibold">Os termos mudaram</p>
        <p className="text-[15px]">
          Os <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" className={link}>termos de uso</a> e a{' '}
          <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" className={link}>política de privacidade</a> foram
          atualizados em {termsDate()}.
        </p>
        <button type="button" className="btn-soft mt-2" onClick={agree}>Li e concordo</button>
      </div>
    </div>
  )
}
