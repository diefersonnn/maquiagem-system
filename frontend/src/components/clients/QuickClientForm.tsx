'use client'

import { useState } from 'react'
import { useRefData } from '@/lib/refdata'
import { createClient, errorMessage } from '@/lib/firestore'
import { fullName } from '@/lib/domain/clients'
import { onlyDigits } from '@/lib/domain/text'
import { useToast } from '@/app/providers'
import { useUnsaved } from '@/components/ui/Sheet'
import ContactField, { useContactInput } from './ContactField'
import { findDuplicate } from './duplicates'

/** Cadastro rápido dentro do agendamento: nome e contato. A ficha completa fica no perfil. */
export default function QuickClientForm({
  initialQuery, onCreated, onCancel,
}: {
  initialQuery: string
  onCreated: (id: string) => void
  onCancel: () => void
}) {
  const ref = useRefData()
  const { addToast } = useToast()
  const looksLikeContact = /^@/.test(initialQuery.trim()) || onlyDigits(initialQuery).length >= 6
  const words = looksLikeContact ? [] : initialQuery.trim().split(/\s+/).filter(Boolean)
  const [firstName, setFirstName] = useState(words[0] ?? '')
  const [lastName, setLastName] = useState(words.slice(1).join(' '))
  const contact = useContactInput()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  useUnsaved(!!(firstName.trim() || lastName.trim() || contact.value))

  const duplicate = contact.valid ? findDuplicate(ref.clients, contact.type, contact.value) : null

  const submit = async () => {
    setError('')
    if (!firstName.trim()) return setError('Informe o nome')
    if (!contact.valid) return setError('Confira o contato')
    if (duplicate) return
    setSaving(true)
    try {
      const { id } = await createClient({
        firstName, lastName, ...contact.fields(),
        birthday: '', skinType: '', allergies: '', preferences: '', notes: '', healthConsent: false,
      })
      addToast('success', `Cadastro de ${firstName.trim()} feito`)
      onCreated(id)
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível cadastrar'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-2xl bg-soft/60 p-4 space-y-3">
      <p className="font-semibold">Cadastrar cliente</p>
      <div className="grid grid-cols-2 gap-2">
        <input className="input" placeholder="Nome" value={firstName} onChange={e => setFirstName(e.target.value)} aria-label="Nome" autoCapitalize="words" />
        <input className="input" placeholder="Sobrenome" value={lastName} onChange={e => setLastName(e.target.value)} aria-label="Sobrenome" autoCapitalize="words" />
      </div>
      <ContactField contact={contact} onChange={() => setError('')} />
      {duplicate && (
        <div className="rounded-2xl bg-goldbg text-goldink p-3 text-[15px]">
          Já existe {fullName(duplicate)} com este contato.{' '}
          <button type="button" className="font-semibold underline" onClick={() => onCreated(duplicate.id)}>Usar este cadastro</button>
        </div>
      )}
      {error && <p className="text-[14px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn-ghost flex-1" onClick={onCancel}>Voltar</button>
        <button type="button" aria-busy={saving} className="btn-primary flex-1" onClick={submit} disabled={saving || !!duplicate}>
          {saving ? 'Cadastrando…' : 'Cadastrar'}
        </button>
      </div>
    </div>
  )
}
