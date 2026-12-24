'use client'

/**
 * Teste grátis: a conta está nele enquanto o vencimento for o que a aprovação deu. O dia da
 * aprovação fica no pedido de cadastro (signupRequests/{uid}.reviewedAt), que a própria pessoa
 * pode ler. A leitura só acontece quando o vencimento está perto (o teste dura 14 dias), e a
 * resposta fica guardada no aparelho para aquele vencimento: um pagamento muda o vencimento e
 * a pergunta é feita de novo.
 */
import { useEffect, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { auth, db } from './firebase'
import { toDate } from './firestore'
import { isTrial, TRIAL_DAYS } from './domain/subscription'

const DAY = 86_400_000
const key = (uid: string) => `blush:teste:${uid}`

function saved(uid: string, paidUntil: number): boolean | null {
  try {
    const value = JSON.parse(localStorage.getItem(key(uid)) ?? 'null')
    return value?.paidUntil === paidUntil && typeof value.trial === 'boolean' ? value.trial : null
  } catch { return null }
}

function save(uid: string, paidUntil: number, trial: boolean) {
  try { localStorage.setItem(key(uid), JSON.stringify({ paidUntil, trial })) } catch { /* pergunta de novo da próxima vez */ }
}

/** true se a conta de quem entrou está no teste grátis. Na dúvida (sem internet, sem pedido), false. */
export function useTrial(paidUntil: Date | null): boolean {
  const uid = auth.currentUser?.uid ?? null
  const due = paidUntil?.getTime() ?? null
  // Com o vencimento longe, não é teste: a aprovação dá no máximo 16 dias
  const near = due !== null && due - Date.now() < (TRIAL_DAYS + 2) * DAY
  const [answer, setAnswer] = useState<{ key: string; trial: boolean } | null>(null)
  const id = uid && near ? `${uid}:${due}` : null

  useEffect(() => {
    if (!uid || !id || due === null) return
    const known = saved(uid, due)
    if (known !== null) { setAnswer({ key: id, trial: known }); return }
    let live = true
    getDoc(doc(db, 'signupRequests', uid)).then(snap => {
      const trial = isTrial(new Date(due), toDate(snap.data()?.reviewedAt))
      save(uid, due, trial)
      if (live) setAnswer({ key: id, trial })
    }, () => { /* sem internet ou sem permissão: fica o aviso de sempre */ })
    return () => { live = false }
  }, [uid, id, due])

  return id !== null && answer?.key === id && answer.trial
}
