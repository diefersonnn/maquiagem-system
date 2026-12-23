'use client'

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { onAuthStateChanged } from 'firebase/auth'
import SignupFields, { focusFirstError } from '@/components/signup/SignupFields'
import TermsCheck from '@/components/signup/TermsCheck'
import BrandMark from '@/components/ui/BrandMark'
import { errorProps, FieldError } from '@/components/ui/FieldError'
import PasswordInput from '@/components/ui/PasswordInput'
import { authErrorMessage } from '@/lib/auth'
import { cleanSignup, PASSWORD_MIN, signupErrors, type SignupForm } from '@/lib/domain/signup'
import { auth } from '@/lib/firebase'
import { createAccount } from '@/lib/signup'

export default function SignupPage() {
  const router = useRouter()
  const [form, setForm] = useState<SignupForm>({ nome: '', whatsapp: '', negocio: '', type: null, aceite: false })
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [tried, setTried] = useState(false)
  const creating = useRef(false)

  // Já entrou: a área logada mostra em que pé está o cadastro. Durante a criação, espera terminar
  useEffect(() => onAuthStateChanged(auth, user => {
    if (user && !creating.current) router.replace('/dashboard')
  }), [router])

  const missing = {
    ...signupErrors(form),
    ...(email.trim() ? {} : { email: 'Informe o seu e-mail' }),
    ...(password.length < PASSWORD_MIN ? { password: `A senha precisa ter pelo menos ${PASSWORD_MIN} caracteres` } : {}),
  }
  // Os erros aparecem depois do primeiro toque em Criar conta e somem conforme cada campo é resolvido
  const errors: { email?: string; password?: string } & typeof missing = tried ? missing : {}

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (Object.keys(missing).length) {
      flushSync(() => setTried(true))
      return focusFirstError(missing)
    }
    setSaving(true)
    creating.current = true
    try {
      await createAccount(cleanSignup(form), email.trim(), password)
      router.replace('/dashboard')
    } catch (err) {
      creating.current = false
      setError(authErrorMessage(err, 'Não foi possível criar a conta. Tente de novo.'))
      setSaving(false)
    }
  }

  return (
    <main className="min-h-dvh flex flex-col items-center px-5 py-10">
      <div className="w-full max-w-sm">
        <BrandMark />
        <form onSubmit={handleSubmit} className="card p-6 mt-8 space-y-4" noValidate>
          <div>
            <h1 className="font-display text-[24px] font-semibold">Criar conta</h1>
            <p className="text-[15px] text-muted mt-1">Cada cadastro passa por uma análise antes de o espaço ser aberto.</p>
          </div>
          <SignupFields form={form} onChange={setForm} errors={errors} />
          <div>
            <label className="label" htmlFor="signup-email">E-mail</label>
            <input
              id="signup-email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              className="input"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="seu@email.com"
              {...errorProps('signup-email', errors.email)}
            />
            <FieldError id="signup-email">{errors.email}</FieldError>
            <p className="hint">Você recebe um link para confirmar.</p>
          </div>
          <div>
            <label className="label" htmlFor="signup-password">Senha</label>
            <PasswordInput id="signup-password" value={password} onChange={setPassword} autoComplete="new-password" error={errors.password} />
            {errors.password
              ? <FieldError id="signup-password">{errors.password}</FieldError>
              : <p className="hint">Pelo menos {PASSWORD_MIN} caracteres.</p>}
          </div>
          <TermsCheck checked={form.aceite} onChange={aceite => { setForm({ ...form, aceite }); setError('') }} error={errors.aceite} />
          {error && <p className="text-[15px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
          <button type="submit" aria-busy={saving} className="btn-primary w-full" disabled={saving}>{saving ? 'Criando…' : 'Criar conta'}</button>
        </form>
        <p className="text-center mt-4 text-[15px] text-muted">
          Já tem conta? <Link href="/login" className="inline-flex items-center min-h-12 px-1 font-semibold text-brand">Entrar</Link>
        </p>
      </div>
    </main>
  )
}
