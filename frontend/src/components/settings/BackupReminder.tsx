'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { DatabaseBackup } from 'lucide-react'
import { useRefData } from '@/lib/refdata'
import { daysSinceBackup, isBackupDue, snoozeBackupReminder } from './backupStatus'

/**
 * Lembrete semanal de backup na tela Hoje (o backup automático do Firestore exige o plano pago).
 * Conta sem nenhuma cliente não tem o que guardar: o lembrete espera a primeira, para não
 * disputar atenção com os primeiros passos.
 */
export default function BackupReminder() {
  const { ready, clients } = useRefData()
  const [days, setDays] = useState<number | null | undefined>(undefined)

  useEffect(() => {
    const now = new Date()
    setDays(isBackupDue(now) ? daysSinceBackup(now) : undefined)
  }, [])

  if (days === undefined || !ready || clients.length === 0) return null

  return (
    <div className="card p-4 flex items-start gap-3">
      <span className="w-10 h-10 rounded-2xl bg-soft text-brand flex items-center justify-center shrink-0">
        <DatabaseBackup size={20} />
      </span>
      <div className="flex-1 min-w-0">
        <p className="font-semibold">Hora do backup da semana</p>
        <p className="text-[15px] text-muted">
          {days === null ? 'Nenhum backup baixado neste aparelho ainda.' : `O último foi há ${days} dias.`}
        </p>
        <div className="flex flex-wrap gap-2 mt-2 -ml-1">
          <Link href="/settings?tab=backup" className="btn-soft">Baixar agora</Link>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => { snoozeBackupReminder(new Date()); setDays(undefined) }}
          >
            Depois
          </button>
        </div>
      </div>
    </div>
  )
}
