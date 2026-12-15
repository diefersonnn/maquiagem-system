'use client'

import { LifeBuoy } from 'lucide-react'
import { EmptyState, ErrorState, Loading } from '@/components/ui/bits'
import { errorMessage } from '@/lib/firestore'
import { useLiveQuery } from '@/lib/live'
import { SUPPORT_LOG_SIZE, supportLogQuery, toSupportEntry } from '@/lib/support'
import { formatDateTime } from '@/lib/utils'
import { SUPPORT_HOURS } from '@/lib/domain/support'

/** Quando o suporte entrou neste espaço. Lido só ao abrir esta tela. */
export default function SupportLogPanel() {
  const { data, error } = useLiveQuery('supportLog', supportLogQuery, toSupportEntry)

  if (error) return <ErrorState message={errorMessage(error, 'Verifique a internet e tente de novo.')} />
  if (!data) return <Loading />

  return (
    <div className="space-y-4">
      <p className="text-[15px] text-muted">
        Para ajudar você, o suporte pode abrir o seu espaço, ver e corrigir os dados. Cada entrada aparece aqui,
        vale por até {SUPPORT_HOURS} horas e não pode ser apagada pelo app.
      </p>
      <div className="card divide-y divide-line">
        {data.length === 0 ? (
          <EmptyState icon={LifeBuoy} title="Nenhum acesso até agora" text="O suporte ainda não entrou no seu espaço." />
        ) : data.map(entry => (
          <div key={entry.id} className="flex items-center gap-3 min-h-[60px] px-4 py-2.5">
            <LifeBuoy size={20} className="text-muted shrink-0" aria-hidden />
            <div className="min-w-0">
              <p className="font-semibold num">{formatDateTime(entry.at)}</p>
              <p className="text-[14px] text-muted truncate">{entry.name}</p>
            </div>
          </div>
        ))}
      </div>
      {data.length === SUPPORT_LOG_SIZE && <p className="text-[14px] text-muted px-1">Aqui aparecem os {SUPPORT_LOG_SIZE} acessos mais recentes.</p>}
    </div>
  )
}
