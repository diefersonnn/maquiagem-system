'use client'

import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { authErrorMessage, sendPasswordReset } from '@/lib/auth'
import { finishWithCode, needsSecondFactor, type MultiFactorResolver } from '@/lib/secondFactor'
import { cleanCode, secondFactorError } from '@/lib/domain/secondFactor'
import { PLATFORM_TAGLINE } from '@/lib/brand'
import { useAuth } from '@/hooks/useAuth'
import BrandMark from '@/components/ui/BrandMark'
import { errorProps, FieldError, focusField } from '@/components/ui/FieldError'
import PasswordInput from '@/components/ui/PasswordInput'

const WRONG_CREDENTIALS = 'E-mail ou senha incorretos'

function loginError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') return WRONG_CREDENTIALS
  const second = secondFactorError(code)
  if (second) return second
  return authErrorMessage(err, 'Não foi possível entrar. Tente de novo.')
}

export default function LoginPage() {
  const router = useRouter()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  // O que falta em cada campo: aparece ao tocar no botão e some ao digitar
  const [missing, setMissing] = useState<{ email?: string; password?: string }>({})
  // Conta com app autenticador: a senha passou e falta o código
  const [resolver, setResolver] = useState<MultiFactorResolver | null>(null)
  const [code, setCode] = useState('')

  // Já está logada: vai direto para Hoje
  useEffect(() => onAuthStateChanged(auth, user => {
    if (user) router.replace('/dashboard')
  }), [router])

  /** Mostra o que falta e leva ao primeiro campo. Devolve true se faltou algo. */
  const showMissing = (next: typeof missing) => {
    flushSync(() => setMissing(next))
    const first = next.email ? 'login-email' : next.password ? 'login-password' : null
    if (first) focusField(document.getElementById(first))
    return first !== null
  }

  const wrongCredentials = error === WRONG_CREDENTIALS && !missing.password

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setNotice('')
    if (showMissing({
      email: email.trim() ? undefined : 'Informe o seu e-mail',
      password: password ? undefined : 'Informe a sua senha',
    })) return
    setLoading(true)
    try {
      await login(email.trim(), password)
      router.replace('/dashboard')
    } catch (err) {
      const pending = needsSecondFactor(err)
      if (pending) {
        setResolver(pending)
        setLoading(false)
        return
      }
      setLoading(false)
      // E-mail ou senha errados: a senha fica marcada, ligada ao aviso, e com o foco para digitar de novo
      const message = loginError(err)
      flushSync(() => setError(message))
      if (message === WRONG_CREDENTIALS) focusField(document.getElementById('login-password'))
    }
  }

  const handleCode = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = cleanCode(code)
    if (!resolver || !clean) return setError('Digite os 6 números que o app autenticador mostra agora.')
    setError('')
    setLoading(true)
    try {
      await finishWithCode(resolver, clean)
      router.replace('/dashboard')
    } catch (err) {
      setError(loginError(err))
      setLoading(false)
    }
  }

  const handleForgot = async () => {
    setError('')
    setNotice('')
    if (showMissing({ email: email.trim() ? undefined : 'Informe o seu e-mail para receber o link' })) return
    setLoading(true)
    try {
      await sendPasswordReset(email.trim())
      setNotice('Se existir uma conta com este e-mail, o link para trocar a senha chega em alguns minutos. Confira também o spam.')
    } catch (err) {
      setError(authErrorMessage(err, 'Não foi possível enviar. Tente de novo.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <BrandMark />
          <p className="text-center text-muted mt-2">{PLATFORM_TAGLINE}</p>
        </div>

        {resolver ? (
          <form onSubmit={handleCode} className="card p-6 space-y-4" noValidate>
            <h1 className="font-display text-[24px] font-semibold">Código do app</h1>
            <p className="text-[15px] text-muted">Abra o app autenticador no celular e digite o código de 6 números do {email.trim()}.</p>
            <div>
              <label className="label" htmlFor="login-code">Código</label>
              <input
                id="login-code"
                className="input tracking-widest"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={7}
                value={code}
                onChange={e => setCode(e.target.value)}
                autoFocus
              />
            </div>
            {error && <p className="text-[15px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
            <button type="submit" aria-busy={loading} className="btn-primary w-full" disabled={loading}>
              {loading ? 'Um instante…' : 'Entrar'}
            </button>
            <button type="button" className="btn w-full text-brand" disabled={loading} onClick={() => { setResolver(null); setCode(''); setError('') }}>Voltar</button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="card p-6 space-y-4" noValidate>
            <h1 className="font-display text-[24px] font-semibold">Entrar</h1>
            <div>
              <label className="label" htmlFor="login-email">E-mail</label>
              <input
                id="login-email"
                type="email"
                inputMode="email"
                autoComplete="username"
                autoCapitalize="none"
                className="input"
                value={email}
                onChange={e => { setEmail(e.target.value); setMissing(m => ({ ...m, email: undefined })) }}
                placeholder="seu@email.com"
                required
                {...errorProps('login-email', missing.email)}
              />
              <FieldError id="login-email">{missing.email}</FieldError>
            </div>
            <div>
              <label className="label" htmlFor="login-password">Senha</label>
              <PasswordInput id="login-password" value={password} onChange={v => { setPassword(v); setMissing(m => ({ ...m, password: undefined })) }} autoComplete="current-password" error={missing.password ?? (wrongCredentials ? error : undefined)} />
              <FieldError id="login-password">{missing.password}</FieldError>
            </div>
            {error && <p id={wrongCredentials ? 'login-password-erro' : undefined} className="text-[15px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
            <button type="submit" aria-busy={loading} className="btn-primary w-full" disabled={loading}>
              {loading ? 'Um instante…' : 'Entrar'}
            </button>
            {notice && <p className="text-[15px] text-muted" role="status">{notice}</p>}
            <button type="button" className="btn w-full text-brand" onClick={handleForgot} disabled={loading}>Esqueci minha senha</button>
          </form>
        )}
        <p className="text-center mt-4 text-[15px] text-muted">
          Ainda não tem conta? <Link href="/cadastro" className="inline-flex items-center min-h-12 px-1 font-semibold text-brand">Criar conta</Link>
        </p>
      </div>
    </main>
  )
}
