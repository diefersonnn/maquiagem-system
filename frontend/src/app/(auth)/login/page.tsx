'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { onAuthStateChanged } from 'firebase/auth'
import { Eye, EyeOff } from 'lucide-react'
import { auth } from '@/lib/firebase'
import { PLATFORM_TAGLINE } from '@/lib/brand'
import { useAuth } from '@/hooks/useAuth'
import BrandMark from '@/components/ui/BrandMark'

function loginError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') return 'E-mail ou senha incorretos'
  if (code === 'auth/too-many-requests') return 'Muitas tentativas. Tente de novo mais tarde.'
  if (code === 'auth/network-request-failed') return 'Sem internet. Verifique a conexão e tente de novo.'
  if (code === 'auth/invalid-email') return 'Confira o e-mail'
  return 'Não foi possível entrar. Tente de novo.'
}

export default function LoginPage() {
  const router = useRouter()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Já está logada: vai direto para Hoje
  useEffect(() => onAuthStateChanged(auth, user => {
    if (user) router.replace('/dashboard')
  }), [router])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email.trim(), password)
      router.replace('/dashboard')
    } catch (err) {
      setError(loginError(err))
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
              onChange={e => setEmail(e.target.value)}
              placeholder="seu@email.com"
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="login-password">Senha</label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                className="input pr-12"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="icon-btn absolute right-0 top-1/2 -translate-y-1/2"
                onClick={() => setShowPassword(v => !v)}
                aria-label={showPassword ? 'Esconder senha' : 'Mostrar senha'}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>
          {error && <p className="text-[15px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
          <button type="submit" className="btn-primary w-full" disabled={loading || !email || !password}>
            {loading ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      </div>
    </main>
  )
}
