'use client'

import { maskPhone } from '@/lib/contact'
import { SIGNUP_NAME_MAX } from '@/lib/domain/signup'
import { TENANT_NAME_MAX, TENANT_TYPES, type TenantType } from '@/lib/domain/tenant'
import { TENANT_TEXTS } from '@/lib/domain/tenantType'

export interface SignupForm {
  nome: string
  whatsapp: string
  negocio: string
  type: TenantType | null
  aceite: boolean
}

/** Campos do cadastro, menos e-mail, senha e o aceite dos termos. */
export default function SignupFields({ form, onChange }: { form: SignupForm; onChange: (form: SignupForm) => void }) {
  const set = (change: Partial<SignupForm>) => onChange({ ...form, ...change })
  return (
    <>
      <div>
        <label className="label" htmlFor="signup-name">Seu nome</label>
        <input id="signup-name" className="input" value={form.nome} onChange={e => set({ nome: e.target.value })} maxLength={SIGNUP_NAME_MAX} autoComplete="name" autoCapitalize="words" />
      </div>
      <div>
        <label className="label" htmlFor="signup-whatsapp">WhatsApp</label>
        <input id="signup-whatsapp" type="tel" inputMode="tel" className="input" value={form.whatsapp} onChange={e => set({ whatsapp: maskPhone(e.target.value) })} placeholder="(11) 99999-9999" autoComplete="tel-national" />
      </div>
      <div>
        <label className="label" htmlFor="signup-business">Nome do negócio</label>
        <input id="signup-business" className="input" value={form.negocio} onChange={e => set({ negocio: e.target.value })} maxLength={TENANT_NAME_MAX} autoComplete="organization" autoCapitalize="words" />
        <p className="hint">Aparece no topo do app. Pode mudar depois.</p>
      </div>
      <div role="group" aria-labelledby="signup-type">
        <p className="label" id="signup-type">Tipo do negócio</p>
        <div className="flex flex-wrap gap-2">
          {TENANT_TYPES.map(t => (
            <button key={t} type="button" className="chip" aria-pressed={form.type === t} onClick={() => set({ type: t })}>{TENANT_TEXTS[t].label}</button>
          ))}
        </div>
      </div>
    </>
  )
}
