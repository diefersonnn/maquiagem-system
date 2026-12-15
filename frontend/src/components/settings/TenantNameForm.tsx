'use client'

import { useEffect, useState } from 'react'
import { saveTenantName } from '@/lib/firestore'
import { useRefData } from '@/lib/refdata'
import { useWrite } from '@/lib/useWrite'
import { TENANT_NAME_MAX } from '@/lib/domain/tenant'

/** Nome do espaço, normalmente o do negócio. */
export default function TenantNameForm() {
  const { tenant } = useRefData()
  const { busy, run } = useWrite()
  const [name, setName] = useState(tenant.name)
  useEffect(() => setName(tenant.name), [tenant.name])
  const clean = name.trim()

  return (
    <section className="card p-4 sm:p-5 space-y-3">
      <h3 className="font-semibold text-[17px]">Nome do espaço</h3>
      <p className="text-[15px] text-muted -mt-2">Aparece no topo do app. Pode ser o nome do seu negócio.</p>
      <input
        className="input"
        value={name}
        onChange={e => setName(e.target.value)}
        maxLength={TENANT_NAME_MAX}
        aria-label="Nome do espaço"
        autoComplete="organization"
      />
      <button
        type="button"
        className="btn-primary w-full"
        onClick={() => run('save', () => saveTenantName(name), 'Nome do espaço atualizado')}
        disabled={!!busy || !clean || clean === tenant.name}
      >
        {busy ? 'Salvando…' : 'Salvar nome do espaço'}
      </button>
    </section>
  )
}
