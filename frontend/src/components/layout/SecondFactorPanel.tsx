'use client'

import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { auth } from '@/lib/firebase'
import { authErrorMessage } from '@/lib/auth'
import { finishAuthenticator, hasAuthenticator, startAuthenticator, type TotpSecret } from '@/lib/secondFactor'
import { cleanCode, groupKey, secondFactorError } from '@/lib/domain/secondFactor'
import PasswordInput from '@/components/ui/PasswordInput'

const message = (err: unknown) =>
  secondFactorError((err as { code?: string } | null)?.code) ?? authErrorMessage(err, 'Não foi possível ligar. Tente de novo.')

/**
 * Liga o app autenticador (Google Authenticator, Microsoft Authenticator, 1Password...) na conta de
 * suporte. Depois disso, entrar pede a senha e o código de 6 números do app.
 */
export default function SecondFactorPanel() {
  const user = auth.currentUser
  const [on, setOn] = useState(() => !!user && hasAuthenticator(user))
  const [step, setStep] = useState<'idle' | 'password' | 'code'>('idle')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [setup, setSetup] = useState<{ secret: TotpSecret; link: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!user) return null

  const begin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      setSetup(await startAuthenticator(user, password))
      setPassword('')
      setStep('code')
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  const finish = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = cleanCode(code)
    if (!clean || !setup) return setError('Digite os 6 números que o app mostra agora.')
    setError('')
    setBusy(true)
    try {
      await finishAuthenticator(user, setup.secret, clean)
      setOn(true)
      setStep('idle')
      setSetup(null)
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="segundo-fator" className="card p-5 mt-8">
      <h2 id="segundo-fator" className="flex items-center gap-2 font-semibold text-[17px]">
        <ShieldCheck size={20} aria-hidden /> App autenticador
      </h2>
      {on ? (
        <p className="text-[15px] text-muted mt-1" role="status">
          Ligado. Para entrar, além da senha, o app pede o código de 6 números do celular.
        </p>
      ) : step === 'idle' ? (
        <>
          <p className="text-[15px] text-muted mt-1">
            Esta conta vê os dados de todos os espaços. Com o app autenticador, quem descobrir a senha não entra sem o seu celular.
          </p>
          <button type="button" className="btn-primary w-full mt-4" onClick={() => setStep('password')}>Ligar o app autenticador</button>
        </>
      ) : step === 'password' ? (
        <form onSubmit={begin} className="mt-3 space-y-3" noValidate>
          <label className="label" htmlFor="segundo-fator-senha">Confirme a senha desta conta</label>
          <PasswordInput id="segundo-fator-senha" value={password} onChange={setPassword} autoComplete="current-password" />
          {error && <p role="alert" className="text-[15px] text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex gap-2">
            <button type="button" className="btn-ghost flex-1" onClick={() => { setStep('idle'); setError('') }} disabled={busy}>Cancelar</button>
            <button type="submit" className="btn-primary flex-1" aria-busy={busy} disabled={busy || !password}>{busy ? 'Um instante…' : 'Continuar'}</button>
          </div>
        </form>
      ) : setup && (
        <form onSubmit={finish} className="mt-3 space-y-3" noValidate>
          <ol className="list-decimal pl-5 space-y-2 text-[15px]">
            <li>
              No celular, abra o app autenticador e adicione uma conta.{' '}
              <a href={setup.link} className="font-semibold text-brand underline">Abrir no app autenticador</a>{' '}
              (se você está no celular) ou digite a chave:
              <code className="block mt-1 rounded-xl bg-ink/[.05] px-3 py-2 font-mono text-[15px] break-all select-all">{groupKey(setup.secret.secretKey)}</code>
            </li>
            <li>Se puder, adicione também num segundo aparelho, para não ficar sem acesso se perder o celular.</li>
            <li>Digite o código de 6 números que o app mostra.</li>
          </ol>
          <label className="label" htmlFor="segundo-fator-codigo">Código</label>
          <input
            id="segundo-fator-codigo"
            className="input tracking-widest"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            value={code}
            onChange={e => setCode(e.target.value)}
          />
          {error && <p role="alert" className="text-[15px] text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex gap-2">
            <button type="button" className="btn-ghost flex-1" onClick={() => { setStep('idle'); setSetup(null); setError('') }} disabled={busy}>Cancelar</button>
            <button type="submit" className="btn-primary flex-1" aria-busy={busy} disabled={busy}>{busy ? 'Ligando…' : 'Ligar'}</button>
          </div>
        </form>
      )}
    </section>
  )
}
