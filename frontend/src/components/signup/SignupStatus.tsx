'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ClipboardList, Clock, MailCheck, Search, UserRoundX } from 'lucide-react'
import AccountGate from '@/components/layout/AccountGate'
import NoTenant from '@/components/layout/NoTenant'
import SupportWhatsApp from '@/components/layout/SupportWhatsApp'
import { authErrorMessage, checkEmailVerified, sendVerification } from '@/lib/auth'
import { PLATFORM_NAME } from '@/lib/brand'
import { maskPhone } from '@/lib/contact'
import { auth } from '@/lib/firebase'
import { errorMessage } from '@/lib/firestore'
import { TRIAL_DAYS } from '@/lib/domain/subscription'
import { cleanSignup, signupErrors, type SignupData, type SignupForm, type SignupRequest } from '@/lib/domain/signup'
import { savedSignupDraft, sendSignupRequest, useSignupRequest } from '@/lib/signup'
import SignupFields, { focusFirstError } from './SignupFields'
import TermsCheck from './TermsCheck'

const ERROR_TEXT = 'text-[15px] text-red-600 dark:text-red-400'
const RESEND_AFTER_MS = 60_000

function VerifyEmail({ email, onVerified }: { email: string | null; onVerified: () => void }) {
  const [checking, setChecking] = useState(false)
  const [resent, setResent] = useState(false)
  const [message, setMessage] = useState('')
  const busy = useRef(false)

  const check = useCallback(async (asked: boolean) => {
    if (busy.current) return
    busy.current = true
    if (asked) { setChecking(true); setMessage('') }
    try {
      if (await checkEmailVerified()) onVerified()
      else if (asked) setMessage('O e-mail ainda não foi confirmado. Abra o link que enviamos e tente de novo.')
    } catch (err) {
      if (asked) setMessage(authErrorMessage(err, 'Não foi possível conferir. Tente de novo.'))
    } finally {
      busy.current = false
      setChecking(false)
    }
  }, [onVerified])

  // Ao voltar do e-mail para esta tela, confere sozinho
  useEffect(() => {
    const onReturn = () => { if (document.visibilityState === 'visible') check(false) }
    window.addEventListener('focus', onReturn)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      window.removeEventListener('focus', onReturn)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [check])

  useEffect(() => {
    if (!resent) return
    const id = setTimeout(() => setResent(false), RESEND_AFTER_MS)
    return () => clearTimeout(id)
  }, [resent])

  const resend = async () => {
    if (!auth.currentUser) return
    setMessage('')
    setResent(true)
    try {
      await sendVerification(auth.currentUser)
    } catch (err) {
      setResent(false)
      setMessage(authErrorMessage(err, 'Não foi possível enviar. Tente de novo.'))
    }
  }

  return (
    <AccountGate
      icon={MailCheck}
      title="Confirme seu e-mail"
      text={`Enviamos um link para ${email ?? 'o seu e-mail'}. Abra o link e volte para esta tela. Se não achar, confira o spam.`}
      email={email}
    >
      {message && <p role="alert" className={ERROR_TEXT}>{message}</p>}
      <button type="button" aria-busy={checking} className="btn-primary w-full" onClick={() => check(true)} disabled={checking}>{checking ? 'Conferindo…' : 'Já confirmei'}</button>
      <button type="button" className="btn-soft w-full" onClick={resend} disabled={resent}>{resent ? 'E-mail enviado' : 'Enviar de novo'}</button>
    </AccountGate>
  )
}

/** Envia sozinho o que foi preenchido no cadastro. Em outro aparelho, ou se falhar, mostra o formulário. */
function RequestForm({ uid, email }: { uid: string; email: string | null }) {
  const [draft] = useState(() => savedSignupDraft(uid))
  const [form, setForm] = useState<SignupForm>(() => draft
    ? { ...draft, whatsapp: maskPhone(draft.whatsapp), aceite: true }
    : { nome: auth.currentUser?.displayName ?? '', whatsapp: '', negocio: '', type: null, aceite: false })
  const [sending, setSending] = useState(draft !== null)
  const [error, setError] = useState('')
  const [tried, setTried] = useState(false)
  const started = useRef(false)

  const send = useCallback(async (data: SignupData) => {
    if (!auth.currentUser) return
    setError('')
    setSending(true)
    try {
      await sendSignupRequest(auth.currentUser, data)
    } catch (err) {
      const denied = (err as { code?: string } | null)?.code === 'permission-denied'
      setError(denied
        ? 'O cadastro não foi aceito. Saia da conta, entre de novo e tente outra vez.'
        : errorMessage(err, 'Não foi possível enviar. Verifique a internet e tente de novo.'))
      setSending(false)
    }
  }, [])

  useEffect(() => {
    if (!draft || started.current) return
    started.current = true
    send(draft)
  }, [draft, send])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const missing = signupErrors(form)
    if (Object.keys(missing).length) {
      flushSync(() => setTried(true))
      return focusFirstError(missing)
    }
    send(cleanSignup(form))
  }
  const errors = tried ? signupErrors(form) : {}

  if (sending) return <AccountGate icon={ClipboardList} title="Enviando seu cadastro" text="Só um instante." email={email} />

  return (
    <AccountGate icon={ClipboardList} title="Complete seu cadastro" text="E-mail confirmado. Confira os dados e envie para análise." email={email}>
      <form className="space-y-4 pb-2" noValidate onSubmit={handleSubmit}>
        <SignupFields form={form} onChange={setForm} errors={errors} />
        <TermsCheck checked={form.aceite} onChange={aceite => { setForm({ ...form, aceite }); setError('') }} error={errors.aceite} />
        {error && <p role="alert" className={ERROR_TEXT}>{error}</p>}
        <button type="submit" className="btn-primary w-full">Enviar para análise</button>
      </form>
    </AccountGate>
  )
}

function RequestResult({ request, email }: { request: SignupRequest; email: string | null }) {
  // Aprovado e mesmo assim sem espaço: o acesso foi retirado depois
  if (request.status === 'aprovado') return <NoTenant access={{ status: 'none' }} email={email} />

  const who = `${request.negocio} (${request.email})`
  return request.status === 'pendente' ? (
    <AccountGate
      icon={Clock}
      title="Cadastro em análise"
      text={`Recebemos o cadastro de ${request.negocio}. Quando for aprovado, o seu espaço abre aqui sozinho.`}
      email={email}
    >
      <ul className="text-left text-[15px] space-y-2 rounded-2xl bg-soft/60 p-4">
        <li><strong>Quem confere é uma pessoa</strong>, em horário comercial. Não precisa deixar esta tela aberta: é só entrar de novo mais tarde.</li>
        <li><strong>Os {TRIAL_DAYS} dias grátis</strong> começam a contar na aprovação, não agora.</li>
        <li>Com pressa? Avise pelo WhatsApp e a análise sai antes.</li>
      </ul>
      <SupportWhatsApp label="Avisar pelo WhatsApp" message={`Oi! Fiz meu cadastro no ${PLATFORM_NAME}: ${who}. Pode analisar, por favor?`} />
    </AccountGate>
  ) : (
    <AccountGate icon={UserRoundX} title="Cadastro não aprovado" text="Se quiser entender o motivo ou corrigir alguma informação, fale com o suporte." email={email}>
      <SupportWhatsApp label="Falar pelo WhatsApp" message={`Oi! Meu cadastro no ${PLATFORM_NAME} não foi aprovado: ${who}. Pode me explicar o motivo?`} />
    </AccountGate>
  )
}

function Request({ uid, email }: { uid: string; email: string | null }) {
  const { request, error } = useSignupRequest(uid)
  if (error) return <NoTenant access={{ status: 'error', error }} email={email} />
  if (request === undefined) return <AccountGate icon={Search} title="Buscando seu cadastro" text="Se demorar, verifique a internet." email={email} />
  return request ? <RequestResult request={request} email={email} /> : <RequestForm uid={uid} email={email} />
}

/** Conta sem espaço: confirmar o e-mail, enviar o pedido e esperar a análise. */
export default function SignupStatus({ uid, email }: { uid: string; email: string | null }) {
  const [verified, setVerified] = useState(() => auth.currentUser?.emailVerified ?? false)
  const onVerified = useCallback(() => setVerified(true), [])
  return verified ? <Request uid={uid} email={email} /> : <VerifyEmail email={email} onVerified={onVerified} />
}
