'use client'

import { useId, useState } from 'react'
import { Facebook, Instagram, MessageCircle } from 'lucide-react'
import type { Client, ContactType } from '@/types'
import {
  CONTACT_TYPES, contactToFields, formatContactInput, getClientContact, getContactOption, isContactValid,
} from '@/lib/contact'

export const CONTACT_ICONS = { whatsapp: MessageCircle, instagram: Instagram, facebook: Facebook }

/**
 * Estado do campo de contato. Guarda um rascunho por sistema, então trocar o sistema
 * sem querer não apaga o que já foi digitado.
 */
export function useContactInput(client?: Client | null) {
  const [type, setType] = useState<ContactType>(() => getClientContact(client).type)
  const [drafts, setDrafts] = useState<Record<ContactType, string>>(() => ({
    whatsapp: client?.phone || '',
    instagram: client?.instagram || '',
    facebook: client?.facebook || '',
  }))
  const value = drafts[type]

  return {
    type,
    value,
    setType,
    setValue: (raw: string) => setDrafts(d => ({ ...d, [type]: formatContactInput(type, raw) })),
    valid: isContactValid(type, value),
    /** Campos prontos para gravar na cliente */
    fields: () => contactToFields(type, value),
  }
}

export type ContactInput = ReturnType<typeof useContactInput>

interface ContactFieldProps {
  contact: ContactInput
  /** Validação nativa do navegador (obrigatório + formato) */
  required?: boolean
  error?: string
  onBlur?: () => void
  onChange?: () => void
  id?: string
}

/** Três botões para o sistema e, embaixo, o campo na linha inteira: o número cabe todo no celular. */
export default function ContactField({ contact, required, error, onBlur, onChange, id }: ContactFieldProps) {
  const option = getContactOption(contact.type)
  const Icon = CONTACT_ICONS[contact.type]
  const showHint = !error && contact.value !== '' && !contact.valid
  const messageId = useId()

  return (
    <div>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Sistema de contato">
        {CONTACT_TYPES.map(o => (
          <button
            key={o.value}
            type="button"
            className="chip px-0 text-[14px]"
            aria-pressed={contact.type === o.value}
            onClick={() => { contact.setType(o.value); onChange?.() }}
          >
            {o.label}
          </button>
        ))}
      </div>
      <div className="relative mt-2">
        <Icon size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
        <input
          id={id}
          className={`input pl-11 ${error ? 'border-red-500 focus:border-red-600 focus:ring-red-600' : ''}`}
          value={contact.value}
          onChange={e => { contact.setValue(e.target.value); onChange?.() }}
          onBlur={onBlur}
          placeholder={option.placeholder}
          required={required}
          pattern={required ? option.pattern : undefined}
          title={required ? option.hint : undefined}
          inputMode={option.inputMode}
          type={contact.type === 'whatsapp' ? 'tel' : 'text'}
          autoCapitalize={contact.type === 'facebook' ? 'words' : 'none'}
          autoCorrect="off"
          spellCheck={false}
          aria-label={option.label}
          aria-invalid={!!error || showHint}
          aria-describedby={error || showHint ? messageId : undefined}
        />
      </div>
      {showHint && <p id={messageId} className="hint">{option.hint}</p>}
      {error && <p id={messageId} className="text-[13px] text-red-600 dark:text-red-400 mt-1.5">{error}</p>}
    </div>
  )
}
