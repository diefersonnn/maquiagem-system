'use client'

import { useMemo, useState } from 'react'
import { Search, UserPlus } from 'lucide-react'
import { useRefData } from '@/lib/refdata'
import { useDebounced, readRecentClients } from '@/lib/hooks'
import { fullName, searchClients, shortName } from '@/lib/domain/clients'
import { onlyDigits } from '@/lib/domain/text'
import { Avatar } from '@/components/ui/bits'
import { errorProps } from '@/components/ui/FieldError'
import ClientContact from './ClientContact'
import QuickClientForm from './QuickClientForm'

/** Busca por nome, @ ou telefone, com as clientes recentes à mão e cadastro rápido. */
export default function ClientPicker({ onPick, error }: { onPick: (id: string) => void; error?: string }) {
  const ref = useRefData()
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const q = useDebounced(query, 150)

  const recent = useMemo(() => {
    const ids = readRecentClients()
    const fromHistory = ids.map(id => ref.clientsById.get(id)).filter((c): c is NonNullable<typeof c> => !!c)
    if (fromHistory.length >= 4) return fromHistory.slice(0, 6)
    // Sem histórico neste aparelho: as cadastradas mais recentemente
    const newest = [...ref.clients]
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
      .filter(c => !fromHistory.includes(c))
    return [...fromHistory, ...newest].slice(0, 6)
  }, [ref.clients, ref.clientsById])

  const results = useMemo(() => (q.trim() ? searchClients(ref.clients, q, 6) : []), [ref.clients, q])

  if (creating) {
    return <QuickClientForm initialQuery={query} onCreated={onPick} onCancel={() => setCreating(false)} />
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
        <input
          className="input pl-11"
          placeholder="Nome, @ ou telefone"
          value={query}
          onChange={e => setQuery(e.target.value)}
          inputMode={onlyDigits(query).length > 2 && !/[a-z]/i.test(query) ? 'tel' : 'text'}
          aria-label="Buscar cliente"
          {...errorProps('booking-client', error)}
          autoComplete="off"
        />
      </div>

      {!q.trim() ? (
        <div className="space-y-2">
          {recent.length > 0 && <p className="text-[14px] text-muted">Recentes</p>}
          <div className="scroll-x -mx-5 px-5 pb-1">
            {recent.map(c => (
              <button key={c.id} type="button" className="chip relative pl-1.5 shrink-0" onClick={() => onPick(c.id)}>
                <Avatar name={fullName(c)} size={36} />
                <span aria-hidden>{shortName(c)}</span>
                <span className="sr-only">{fullName(c)}</span>
              </button>
            ))}
            <button type="button" className="chip shrink-0 text-brand" onClick={() => setCreating(true)}>
              <UserPlus size={18} /> Cadastrar
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-line overflow-hidden divide-y divide-line">
          {results.map(c => (
            <button
              key={c.id}
              type="button"
              onClick={() => onPick(c.id)}
              className="flex items-center gap-3 w-full min-h-[60px] px-3 py-2 text-left hover:bg-ink/[.03] active:bg-ink/[.06]"
            >
              <Avatar name={fullName(c)} size={40} />
              <span className="min-w-0 flex-1">
                <span className="font-semibold line-clamp-2 break-words">{fullName(c)}</span>
                <ClientContact client={c} className="text-[14px] text-muted" />
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex items-center gap-3 w-full min-h-[56px] px-4 text-left text-brand font-semibold hover:bg-ink/[.03]"
          >
            <UserPlus size={20} /> {results.length ? 'Cadastrar outra pessoa' : `Cadastrar “${query.trim()}”`}
          </button>
        </div>
      )}
    </div>
  )
}
