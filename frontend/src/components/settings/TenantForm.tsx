'use client'

import { useEffect, useState } from 'react'
import { saveTenant } from '@/lib/firestore'
import { useRefData } from '@/lib/refdata'
import { useWrite } from '@/lib/useWrite'
import { TENANT_NAME_MAX, TENANT_TYPES } from '@/lib/domain/tenant'
import { TENANT_TEXTS } from '@/lib/domain/tenantType'

/** Nome do espaço, normalmente o do negócio. O suporte muda também o tipo. */
export default function TenantForm() {
  const { tenant, support } = useRefData()
  const { busy, run } = useWrite()
  const [name, setName] = useState(tenant.name)
  const [type, setType] = useState(tenant.type)
  useEffect(() => setName(tenant.name), [tenant.name])
  useEffect(() => setType(tenant.type), [tenant.type])
  const clean = name.trim()

  return (
    <form
      className="card p-4 sm:p-5 space-y-3"
      onSubmit={e => {
        e.preventDefault()
        run('save', () => saveTenant(name, support ? type : undefined), support ? 'Espaço atualizado' : 'Nome do espaço atualizado')
      }}
    >
      <h2 className="font-semibold text-[17px]">Nome do espaço</h2>
      <p className="text-[15px] text-muted -mt-2">Aparece no topo do app. Pode ser o nome do {support ? '' : 'seu '}negócio.</p>
      <input
        className="input"
        value={name}
        onChange={e => setName(e.target.value)}
        maxLength={TENANT_NAME_MAX}
        aria-label="Nome do espaço"
        autoComplete="organization"
      />
      {support && (
        <>
          <h2 className="font-semibold text-[17px] pt-2">Tipo do espaço</h2>
          <p className="text-[15px] text-muted -mt-2">Muda as mensagens prontas, as categorias de compra e os exemplos. Os dados ficam iguais.</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo do espaço">
            {TENANT_TYPES.map(t => (
              <button key={t} type="button" className="chip" aria-pressed={type === t} onClick={() => setType(t)}>{TENANT_TEXTS[t].label}</button>
            ))}
          </div>
        </>
      )}
      <button type="submit" aria-busy={!!busy} className="btn-primary w-full" disabled={!!busy || !clean || (clean === tenant.name && type === tenant.type)}>
        {busy ? 'Salvando…' : support ? 'Salvar espaço' : 'Salvar nome do espaço'}
      </button>
    </form>
  )
}
