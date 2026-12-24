'use client'

import { useState } from 'react'
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword, updateProfile } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { useToast } from '@/app/providers'
import { PROFILE_EVENT } from '@/hooks/useAuth'
import { PASSWORD_MIN } from '@/lib/domain/signup'
import { FieldError, useFieldError } from '@/components/ui/FieldError'

function authError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') return 'Senha atual incorreta'
  if (code === 'auth/weak-password') return 'A nova senha precisa ter pelo menos 6 caracteres'
  if (code === 'auth/too-many-requests') return 'Muitas tentativas. Tente de novo mais tarde.'
  if (code === 'auth/requires-recent-login') return 'Por segurança, saia e entre de novo antes de trocar a senha'
  if (code === 'auth/network-request-failed') return 'Sem internet. Tente de novo.'
  return 'Não foi possível atualizar. Tente de novo.'
}

/**
 * Nome exibido e troca de senha (na conta do Firebase Authentication, não no banco).
 * São dois formulários separados, e o da senha leva o e-mail num campo escondido: sem isso, o
 * navegador toma o "Seu nome" pelo usuário da senha e preenche com o e-mail salvo.
 */
export default function ProfileForm() {
  const { addToast } = useToast()
  const user = auth.currentUser
  const [name, setName] = useState(user?.displayName ?? '')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirmNext, setConfirmNext] = useState('')
  const [saving, setSaving] = useState<'name' | 'password' | null>(null)
  const [error, setError] = useState('')
  const field = useFieldError()

  const saveName = async () => {
    if (!user || !name.trim()) return
    setSaving('name')
    try {
      await updateProfile(user, { displayName: name.trim() })
      window.dispatchEvent(new Event(PROFILE_EVENT))
      addToast('success', 'Nome atualizado')
    } catch (err) {
      addToast('error', authError(err))
    } finally {
      setSaving(null)
    }
  }

  const savePassword = async () => {
    setError('')
    field.clear()
    if (!user?.email) return
    if (!current) return field.fail('pw-current', 'Informe a senha atual')
    if (next.length < PASSWORD_MIN) return field.fail('pw-new', `A nova senha precisa ter pelo menos ${PASSWORD_MIN} caracteres`)
    if (next !== confirmNext) return field.fail('pw-confirm', 'A confirmação não bate com a nova senha')
    setSaving('password')
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, current))
      await updatePassword(user, next)
      setCurrent('')
      setNext('')
      setConfirmNext('')
      addToast('success', 'Senha trocada')
    } catch (err) {
      setError(authError(err))
    } finally {
      setSaving(null)
    }
  }

  return (
    <div className="space-y-4">
      <form className="card p-4 sm:p-5 space-y-3" onSubmit={e => { e.preventDefault(); saveName() }}>
        <h2 className="font-semibold text-[17px]">Seu nome</h2>
        <p className="text-[15px] text-muted -mt-2">Aparece assim na saudação da tela Hoje.</p>
        <input className="input" value={name} onChange={e => setName(e.target.value)} aria-label="Seu nome" autoComplete="name" />
        <p className="text-[14px] text-muted">E-mail de acesso: {user?.email}</p>
        <button type="submit" aria-busy={saving === 'name'} className="btn-primary w-full" disabled={saving !== null || !name.trim() || name.trim() === (user?.displayName ?? '')}>
          {saving === 'name' ? 'Salvando…' : 'Salvar nome'}
        </button>
      </form>

      <form className="card p-4 sm:p-5 space-y-3" onChange={field.onEdit} onSubmit={e => { e.preventDefault(); savePassword() }}>
        <h2 className="font-semibold text-[17px]">Trocar a senha</h2>
        <input type="email" name="username" className="hidden" value={user?.email ?? ''} readOnly autoComplete="username" tabIndex={-1} aria-hidden />
        <div>
          <label className="label" htmlFor="pw-current">Senha atual</label>
          <input id="pw-current" {...field.props('pw-current')} type="password" className="input" value={current} onChange={e => setCurrent(e.target.value)} autoComplete="current-password" />
          <FieldError id="pw-current">{field.of('pw-current')}</FieldError>
        </div>
        <div>
          <label className="label" htmlFor="pw-new">Nova senha</label>
          <input id="pw-new" {...field.props('pw-new')} type="password" className="input" value={next} onChange={e => setNext(e.target.value)} autoComplete="new-password" />
          <FieldError id="pw-new">{field.of('pw-new')}</FieldError>
          <p className="hint">Pelo menos {PASSWORD_MIN} caracteres.</p>
        </div>
        <div>
          <label className="label" htmlFor="pw-confirm">Repita a nova senha</label>
          <input id="pw-confirm" {...field.props('pw-confirm')} type="password" className="input" value={confirmNext} onChange={e => setConfirmNext(e.target.value)} autoComplete="new-password" />
          <FieldError id="pw-confirm">{field.of('pw-confirm')}</FieldError>
        </div>
        {error && <p className="text-[15px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
        <button type="submit" aria-busy={saving === 'password'} className="btn-primary w-full" disabled={saving !== null}>
          {saving === 'password' ? 'Trocando…' : 'Trocar senha'}
        </button>
      </form>
    </div>
  )
}
