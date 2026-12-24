'use client'

import { useState } from 'react'
import type { Client } from '@/types'
import Sheet, { useChanged } from '@/components/ui/Sheet'
import { FieldError, useFieldError } from '@/components/ui/FieldError'
import { useToast } from '@/app/providers'
import { useRefData } from '@/lib/refdata'
import { createClient, errorMessage, updateClient, type ClientInput } from '@/lib/firestore'
import { QUEUED_MESSAGE } from '@/lib/useWrite'
import { getClientContact } from '@/lib/contact'
import { SKIN_TYPES, fullName, healthConsent, parseBirthday, toBirthday } from '@/lib/domain/clients'
import { formatDate } from '@/lib/utils'
import ContactField, { useContactInput } from './ContactField'
import { findDuplicate } from './duplicates'
import TagField from './TagField'
import MessageButton from './MessageButton'
import { healthConsentMessage } from '@/lib/domain/messages'

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

/** Cadastro completo, com a ficha: aniversário, pele, alergias e preferências. */
export default function ClientFormSheet({
  client, onClose, onSaved,
}: {
  client?: Client | null
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const ref = useRefData()
  const { addToast } = useToast()
  const editing = !!client
  const birthday = parseBirthday(client?.birthday)

  const [firstName, setFirstName] = useState(client?.firstName ?? '')
  const [lastName, setLastName] = useState(client?.lastName ?? '')
  const contact = useContactInput(client)
  const [bDay, setBDay] = useState(birthday ? String(birthday.day) : '')
  const [bMonth, setBMonth] = useState(birthday ? String(birthday.month) : '')
  const [skinType, setSkinType] = useState(client?.skinType ?? '')
  const [allergies, setAllergies] = useState(client?.allergies ?? '')
  // Quem já tem a data da autorização vem marcado; alergia antiga sem data pede a marcação para salvar
  const [consent, setConsent] = useState(!!client?.healthConsentAt)
  const [preferences, setPreferences] = useState(client?.preferences ?? '')
  const [notes, setNotes] = useState(client?.notes ?? '')
  const [tags, setTags] = useState<string[]>(client?.tags ?? [])
  const [error, setError] = useState('')
  const field = useFieldError()
  const [saving, setSaving] = useState(false)
  const dirty = useChanged([firstName, lastName, contact.type, contact.value, bDay, bMonth, skinType, allergies, consent, preferences, notes, tags])

  const duplicate = contact.valid ? findDuplicate(ref.clients, contact.type, contact.value, client?.id) : null
  // Cadastros antigos com telefone fora do formato podem ser salvos sem mexer no telefone
  const original = getClientContact(client)
  const contactUnchanged = editing && original.type === contact.type && original.value === contact.value
  const skins = skinType && !SKIN_TYPES.includes(skinType) ? [...SKIN_TYPES, skinType] : SKIN_TYPES

  const submit = async () => {
    setError('')
    field.clear()
    if (!firstName.trim()) return field.fail('client-first', 'Informe o nome')
    if (!contact.valid && !contactUnchanged) return field.fail('client-contact', contact.value ? 'Confira o contato' : 'Informe o contato')
    if (duplicate) return field.fail('client-contact', `Já existe ${fullName(duplicate)} com este contato`)
    if (!!bDay !== !!bMonth) return field.fail(bDay ? 'client-bmonth' : 'client-bday-day', 'Escolha o dia e o mês do aniversário')
    const birthdayValue = bDay && bMonth ? toBirthday(Number(bDay), Number(bMonth)) : ''
    if (birthdayValue && !parseBirthday(birthdayValue)) return field.fail('client-bday-day', 'Esse dia não existe no mês escolhido')
    if (healthConsent(allergies, consent, client?.healthConsentAt) === 'missing') return field.fail('client-consent', 'Marque que a pessoa autorizou anotar as alergias, ou deixe o campo vazio')

    const input: ClientInput = {
      firstName, lastName, ...contact.fields(),
      birthday: birthdayValue, skinType, allergies, preferences, notes, healthConsent: consent, tags,
    }
    setSaving(true)
    try {
      if (client) {
        const result = await updateClient(client.id, input, client.healthConsentAt ?? null)
        addToast(result === 'queued' ? 'info' : 'success', result === 'queued' ? QUEUED_MESSAGE : 'Cadastro atualizado')
        onSaved?.(client.id)
      } else {
        const { id, result } = await createClient(input)
        addToast(result === 'queued' ? 'info' : 'success', result === 'queued' ? QUEUED_MESSAGE : `Cadastro de ${firstName.trim()} feito`)
        onSaved?.(id)
      }
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      dirty={dirty}
      title={editing ? 'Editar cliente' : 'Cadastrar cliente'}
      footer={
        <div className="space-y-2">
          {error && <p className="text-[15px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
          <button type="button" aria-busy={saving} className="btn-primary w-full" onClick={submit} disabled={saving}>
            {saving ? 'Salvando…' : editing ? 'Salvar alterações' : 'Cadastrar'}
          </button>
        </div>
      }
    >
      <div className="space-y-5 pt-1" onChange={field.onEdit}>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label" htmlFor="client-first">Nome</label>
            <input id="client-first" className="input" value={firstName} onChange={e => setFirstName(e.target.value)} autoCapitalize="words" autoComplete="off" {...field.props('client-first')} />
            <FieldError id="client-first">{field.of('client-first')}</FieldError>
          </div>
          <div>
            <label className="label" htmlFor="client-last">Sobrenome</label>
            <input id="client-last" className="input" value={lastName} onChange={e => setLastName(e.target.value)} autoCapitalize="words" autoComplete="off" />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="client-contact">Contato</label>
          <ContactField id="client-contact" contact={contact} error={field.of('client-contact')} onChange={() => { setError(''); field.clear() }} />
          {duplicate && (
            <p className="mt-2 rounded-2xl bg-goldbg text-goldink p-3 text-[15px]">
              Já existe {fullName(duplicate)} com este contato.
            </p>
          )}
        </div>

        <div className="pt-1 border-t border-line">
          <p className="eyebrow mt-4 mb-3">Ficha</p>

          <div className="space-y-5">
            <div>
              <span className="label" id="client-bday">Aniversário</span>
              <div className="grid grid-cols-[6rem_1fr] gap-2" role="group" aria-labelledby="client-bday">
                <select id="client-bday-day" className="select" value={bDay} onChange={e => setBDay(e.target.value)} aria-label="Dia do aniversário" {...field.props('client-bday-day')}>
                  <option value="">Dia</option>
                  {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                </select>
                <select id="client-bmonth" className="select" value={bMonth} onChange={e => setBMonth(e.target.value)} aria-label="Mês do aniversário" {...field.props('client-bmonth')}>
                  <option value="">Mês</option>
                  {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
              </div>
              <FieldError id="client-bday-day">{field.of('client-bday-day')}</FieldError>
              <FieldError id="client-bmonth">{field.of('client-bmonth')}</FieldError>
            </div>

            <div>
              <span className="label">Pele</span>
              <div className="flex flex-wrap gap-2">
                {skins.map(s => (
                  <button key={s} type="button" className="chip" aria-pressed={skinType === s} onClick={() => setSkinType(skinType === s ? '' : s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="label" htmlFor="client-allergies">Alergias</label>
              <input id="client-allergies" className="input" value={allergies} onChange={e => setAllergies(e.target.value)} placeholder={`Ex.: ${ref.texts.examples.allergies}`} />
              <p className="hint">Aparece em destaque no agendamento. É informação de saúde: anote só com a autorização da pessoa.</p>
              {allergies.trim() !== '' && (
                <label className="mt-2 flex items-start gap-3 text-[15px] cursor-pointer">
                  <input id="client-consent" type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-brand" checked={consent} onChange={e => setConsent(e.target.checked)} {...field.props('client-consent')} />
                  <span>
                    A pessoa autorizou anotar
                    {consent && client?.healthConsentAt && <span className="block text-muted">Desde {formatDate(client.healthConsentAt)}</span>}
                  </span>
                </label>
              )}
              <FieldError id="client-consent">{field.of('client-consent')}</FieldError>
              {allergies.trim() !== '' && !consent && contact.valid && (
                <div className="mt-2 space-y-1">
                  <p className="hint">Ainda não perguntou? Mande a pergunta pronta e marque quando ela responder que sim.</p>
                  <MessageButton
                    client={{ ...client, firstName, ...contact.fields() } as Client}
                    message={healthConsentMessage(firstName, allergies)}
                    label="Pedir a autorização"
                    variant="outline"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="label" htmlFor="client-prefs">Preferências</label>
              <textarea id="client-prefs" className="input py-3 min-h-[88px]" value={preferences} onChange={e => setPreferences(e.target.value)} placeholder={`Ex.: ${ref.texts.examples.preferences}`} />
            </div>

            <div>
              <label className="label" htmlFor="client-notes">Observações</label>
              <textarea id="client-notes" className="input py-3 min-h-[88px]" value={notes} onChange={e => setNotes(e.target.value)} />
            </div>

            <TagField tags={tags} onChange={setTags} />
          </div>
        </div>
      </div>
    </Sheet>
  )
}
