'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, MessageCircle } from 'lucide-react'
import { ErrorState } from '@/components/ui/bits'
import Sheet from '@/components/ui/Sheet'
import { PLATFORM_NAME } from '@/lib/brand'
import { maskPhone } from '@/lib/contact'
import { errorMessage } from '@/lib/firestore'
import { approveSignup, loadSignupRequests, refuseSignup, SIGNUP_QUEUE_SIZE } from '@/lib/signup'
import { cn, formatDateTime } from '@/lib/utils'
import { whatsappLink } from '@/lib/domain/messages'
import type { SignupRequest } from '@/lib/domain/signup'
import { TRIAL_DAYS } from '@/lib/domain/subscription'
import { TENANT_TEXTS } from '@/lib/domain/tenantType'
import { firstWord } from '@/lib/domain/text'

type Decision = 'aprovado' | 'recusado'

function reviewError(err: unknown) {
  const denied = (err as { code?: string } | null)?.code === 'permission-denied'
  return denied ? 'O banco recusou. O cadastro pode já ter sido analisado: recarregue a página.' : errorMessage(err)
}

function reviewMessage(request: SignupRequest, done: Decision | null) {
  const hello = `Oi, ${firstWord(request.nome)}!`
  if (done === 'aprovado') return `${hello} Seu cadastro no ${PLATFORM_NAME} foi aprovado, e os primeiros ${TRIAL_DAYS} dias são grátis. É só entrar com o seu e-mail: ${window.location.origin}`
  if (done === 'recusado') return `${hello} Vi o seu cadastro no ${PLATFORM_NAME} e, por enquanto, não foi aprovado. Posso explicar por aqui.`
  return `${hello} Recebi o seu cadastro no ${PLATFORM_NAME}.`
}

function ReviewSheet({ request, reviewerUid, onReviewed, onClose }: {
  request: SignupRequest
  reviewerUid: string
  /** paidUntil: fim do teste grátis, só na aprovação */
  onReviewed: (decision: Decision, paidUntil: Date | null) => void
  onClose: () => void
}) {
  const [busy, setBusy] = useState<Decision | null>(null)
  const [done, setDone] = useState<Decision | null>(null)
  const [error, setError] = useState('')

  const decide = async (decision: Decision) => {
    setError('')
    setBusy(decision)
    try {
      const paidUntil = decision === 'aprovado' ? await approveSignup(request, reviewerUid) : null
      if (decision === 'recusado') await refuseSignup(request, reviewerUid)
      setDone(decision)
      onReviewed(decision, paidUntil)
    } catch (err) {
      setError(reviewError(err))
    } finally {
      setBusy(null)
    }
  }

  const status = done ?? request.status
  const link = whatsappLink(request.whatsapp, reviewMessage(request, done))
  const details: [string, string][] = [
    ['Nome', request.nome],
    ['E-mail', request.email],
    ['WhatsApp', maskPhone(request.whatsapp)],
    ['Tipo', TENANT_TEXTS[request.type].label],
    ['Enviado em', formatDateTime(request.createdAt)],
  ]

  return (
    <Sheet
      open
      onClose={onClose}
      title={request.negocio}
      subtitle={status === 'aprovado' ? 'Aprovado: o espaço foi criado' : status === 'recusado' ? 'Cadastro recusado' : 'Cadastro em análise'}
      footer={done ? (
        <button type="button" className="btn-soft w-full" onClick={onClose}>Fechar</button>
      ) : (
        <div className="flex gap-2">
          {request.status === 'pendente' && (
            <button type="button" aria-busy={busy === 'recusado'} className="btn-danger flex-1" disabled={busy !== null} onClick={() => decide('recusado')}>
              {busy === 'recusado' ? 'Recusando…' : 'Recusar'}
            </button>
          )}
          <button type="button" aria-busy={busy === 'aprovado'} className="btn-primary flex-1" disabled={busy !== null} onClick={() => decide('aprovado')}>
            {busy === 'aprovado' ? 'Aprovando…' : 'Aprovar'}
          </button>
        </div>
      )}
    >
      <dl className="divide-y divide-line">
        {details.map(([label, value]) => (
          <div key={label} className="py-2.5 flex gap-3">
            <dt className="w-24 shrink-0 text-[15px] text-muted">{label}</dt>
            <dd className="min-w-0 font-medium break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {error && <p role="alert" className="mt-2 text-[15px] text-red-600 dark:text-red-400">{error}</p>}
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer" className={cn('w-full mt-3', done ? 'btn-primary' : 'btn-soft')}>
          <MessageCircle size={20} /> {done ? 'Avisar no WhatsApp' : 'Falar no WhatsApp'}
        </a>
      )}
    </Sheet>
  )
}

/** Cadastros esperando o suporte. Os recusados só são lidos quando pedidos. */
export default function SignupQueue({ reviewerUid, onApproved }: { reviewerUid: string; onApproved: (request: SignupRequest, paidUntil: Date | null) => void }) {
  const [queue, setQueue] = useState<'pendente' | 'recusado'>('pendente')
  const [attempt, setAttempt] = useState(0)
  const [list, setList] = useState<SignupRequest[] | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<SignupRequest | null>(null)

  useEffect(() => {
    let current = true
    setList(null)
    setError('')
    loadSignupRequests(queue).then(
      rows => { if (current) setList(rows) },
      err => { if (current) setError(errorMessage(err, 'Verifique a internet e tente de novo.')) },
    )
    return () => { current = false }
  }, [queue, attempt])

  const refused = queue === 'recusado'

  const onReviewed = useCallback((request: SignupRequest, decision: Decision, paidUntil: Date | null) => {
    setList(rows => rows && rows.filter(r => r.id !== request.id))
    if (decision === 'aprovado') onApproved(request, paidUntil)
  }, [onApproved])

  return (
    <section aria-label="Cadastros">
      <div className="flex items-center justify-between gap-2 min-h-12">
        <h2 className="font-semibold text-[17px]">{refused ? 'Cadastros recusados' : 'Cadastros para analisar'}</h2>
        <button type="button" className="btn px-2 -mr-2 text-brand" onClick={() => setQueue(refused ? 'pendente' : 'recusado')}>
          {refused ? 'Ver pendentes' : 'Ver recusados'}
        </button>
      </div>

      {error ? <ErrorState message={error} onRetry={() => setAttempt(n => n + 1)} /> : !list ? (
        <p className="text-[15px] text-muted" role="status">Buscando…</p>
      ) : list.length === 0 ? (
        <p className="text-[15px] text-muted">{refused ? 'Nenhum cadastro recusado.' : 'Nenhum cadastro esperando.'}</p>
      ) : (
        <div className="card overflow-hidden divide-y divide-line">
          {list.map(r => (
            <button
              key={r.id}
              type="button"
              onClick={() => setOpen(r)}
              className="flex items-center gap-3 w-full min-h-[64px] px-4 py-2.5 text-left hover:bg-ink/[.03] active:bg-ink/[.06]"
            >
              <span className="flex-1 min-w-0">
                <span className="block font-semibold truncate">{r.negocio}</span>
                <span className="block text-[14px] text-muted truncate">{TENANT_TEXTS[r.type].label} · {r.nome}</span>
              </span>
              <ChevronRight size={18} className="text-muted shrink-0" aria-hidden />
            </button>
          ))}
        </div>
      )}
      {list?.length === SIGNUP_QUEUE_SIZE && (
        <p className="hint px-1">Aparecem até {SIGNUP_QUEUE_SIZE} por vez. Depois de analisar, recarregue a página para ver os outros.</p>
      )}

      {open && (
        <ReviewSheet
          request={open}
          reviewerUid={reviewerUid}
          onClose={() => setOpen(null)}
          onReviewed={(decision, paidUntil) => onReviewed(open, decision, paidUntil)}
        />
      )}
    </section>
  )
}
