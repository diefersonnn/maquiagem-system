'use client'

import { errorProps, FieldError, focusField } from '@/components/ui/FieldError'
import { maskPhone } from '@/lib/contact'
import { SIGNUP_NAME_MAX, type SignupErrors, type SignupForm } from '@/lib/domain/signup'
import { TENANT_NAME_MAX, TENANT_TYPES } from '@/lib/domain/tenant'
import { TENANT_TEXTS } from '@/lib/domain/tenantType'

/** O campo de cada erro, na ordem da tela. */
const FIELD_IDS = {
  nome: 'signup-name', whatsapp: 'signup-whatsapp', negocio: 'signup-business', type: 'signup-type',
  email: 'signup-email', password: 'signup-password', aceite: 'signup-terms',
}

/** Leva ao primeiro campo com erro. */
export function focusFirstError(errors: Partial<Record<keyof typeof FIELD_IDS, string>>) {
  const first = (Object.keys(FIELD_IDS) as (keyof typeof FIELD_IDS)[]).find(key => errors[key])
  const field = first && document.getElementById(FIELD_IDS[first])
  focusField(field && first === 'type' ? field.querySelector('button') : field || null)
}

/** Campos do cadastro, menos e-mail, senha e o aceite dos termos. */
export default function SignupFields({ form, onChange, errors = {} }: { form: SignupForm; onChange: (form: SignupForm) => void; errors?: SignupErrors }) {
  const set = (change: Partial<SignupForm>) => onChange({ ...form, ...change })
  return (
    <>
      <div>
        <label className="label" htmlFor="signup-name">Seu nome</label>
        <input id="signup-name" className="input" value={form.nome} onChange={e => set({ nome: e.target.value })} maxLength={SIGNUP_NAME_MAX} autoComplete="name" autoCapitalize="words" {...errorProps('signup-name', errors.nome)} />
        <FieldError id="signup-name">{errors.nome}</FieldError>
      </div>
      <div>
        <label className="label" htmlFor="signup-whatsapp">WhatsApp</label>
        <input id="signup-whatsapp" type="tel" inputMode="tel" className="input" value={form.whatsapp} onChange={e => set({ whatsapp: maskPhone(e.target.value) })} placeholder="(11) 99999-9999" autoComplete="tel-national" {...errorProps('signup-whatsapp', errors.whatsapp)} />
        <FieldError id="signup-whatsapp">{errors.whatsapp}</FieldError>
      </div>
      <div>
        <label className="label" htmlFor="signup-business">Nome do negócio</label>
        <input id="signup-business" className="input" value={form.negocio} onChange={e => set({ negocio: e.target.value })} maxLength={TENANT_NAME_MAX} autoComplete="organization" autoCapitalize="words" {...errorProps('signup-business', errors.negocio)} />
        <FieldError id="signup-business">{errors.negocio}</FieldError>
        <p className="hint">Aparece no topo do app. Pode mudar depois.</p>
      </div>
      <div role="group" id="signup-type" aria-labelledby="signup-type-label" aria-describedby={errorProps('signup-type', errors.type)['aria-describedby']}>
        <p className="label" id="signup-type-label">Tipo do negócio</p>
        <div className="flex flex-wrap gap-2">
          {TENANT_TYPES.map(t => (
            <button key={t} type="button" className="chip" aria-pressed={form.type === t} onClick={() => set({ type: t })}>{TENANT_TEXTS[t].label}</button>
          ))}
        </div>
        <FieldError id="signup-type">{errors.type}</FieldError>
      </div>
    </>
  )
}
