'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, DatabaseBackup, Download, ShieldCheck } from 'lucide-react'
import { useToast } from '@/app/providers'
import { formatDateTime } from '@/lib/utils'
import { plural } from '@/lib/domain/text'
import {
  BACKUP_COLLECTION_LABELS, BACKUP_COLLECTIONS, downloadBackup, exportFirestoreBackup,
} from '@/lib/backup'
import { readLastBackup, saveLastBackup, type LastBackup } from './backupStatus'

/** Baixa uma cópia de tudo em .json. Só lê o banco: nada é alterado ou apagado. */
export default function BackupPanel() {
  const { addToast } = useToast()
  const [loading, setLoading] = useState(false)
  const [lastBackup, setLastBackup] = useState<LastBackup | null>(null)

  useEffect(() => setLastBackup(readLastBackup()), [])

  const handleBackup = async () => {
    setLoading(true)
    try {
      const backup = await exportFirestoreBackup()
      const fileName = downloadBackup(backup)
      const info: LastBackup = { at: backup.exportedAt, fileName, counts: backup.counts }
      saveLastBackup(info)
      setLastBackup(info)
      addToast('success', `Backup gerado! Procure o arquivo ${fileName} na pasta Downloads.`)
    } catch (err) {
      addToast('error', (err as { code?: string } | null)?.code === 'unavailable'
        ? 'Sem conexão com o Firebase. Verifique a internet e tente de novo.'
        : 'Erro ao gerar o backup. Nada foi alterado, tente de novo.')
    } finally {
      setLoading(false)
    }
  }

  const total = lastBackup ? Object.values(lastBackup.counts).reduce((sum, n) => sum + n, 0) : 0

  return (
    <div className="space-y-4">
      <div className="card p-5 space-y-4">
        <div className="flex items-start gap-3">
          <span className="w-11 h-11 rounded-2xl bg-soft text-brand flex items-center justify-center shrink-0">
            <DatabaseBackup size={22} />
          </span>
          <div className="flex-1 min-w-0 break-words">
            <p className="font-semibold">Cópia completa em arquivo .json</p>
            <p className="text-[15px] text-muted mt-0.5">
              Clientes, atendimentos, Caixa, compras, serviços, formas de pagamento e ajustes.
              O backup <strong className="text-ink">só lê</strong> os dados: nada é alterado ou apagado.
            </p>
          </div>
        </div>

        <button type="button" aria-busy={loading} onClick={handleBackup} disabled={loading} className="btn-primary w-full sm:w-auto">
          <Download size={20} />
          {loading ? 'Gerando backup…' : 'Baixar backup'}
        </button>

        {lastBackup && (
          <div className="rounded-2xl bg-ink/[.04] p-4 space-y-2">
            <p className="text-[15px] flex items-start gap-2">
              <ShieldCheck size={20} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                Último backup neste aparelho: <strong>{formatDateTime(lastBackup.at)}</strong> ({plural(total, 'registro', 'registros')})
              </span>
            </p>
            <p className="text-[13px] text-muted break-all">Arquivo: {lastBackup.fileName}</p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-[14px] text-muted">
              {BACKUP_COLLECTIONS.map(name => (
                <li key={name} className="flex justify-between gap-3">
                  <span>{BACKUP_COLLECTION_LABELS[name]}</span>
                  <span className="font-semibold text-ink num">{lastBackup.counts[name] ?? 0}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="flex items-start gap-3 p-4 rounded-2xl bg-goldbg text-goldink text-[15px]">
        <AlertTriangle size={20} className="shrink-0 mt-0.5" />
        <p>
          Guarde uma cópia também fora do aparelho (Google Drive, pendrive ou e-mail) e faça um novo backup pelo
          menos uma vez por semana. O arquivo tem dados pessoais de clientes: não compartilhe.
        </p>
      </div>
    </div>
  )
}
