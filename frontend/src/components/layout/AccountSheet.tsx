'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, ClipboardCheck, DatabaseBackup, LogOut, Moon, Settings } from 'lucide-react'
import Sheet from '@/components/ui/Sheet'
import { Avatar, Switch } from '@/components/ui/bits'
import { useAuth } from '@/hooks/useAuth'
import { useRefData } from '@/lib/refdata'
import { useTheme } from '@/app/providers'
import { initials } from '@/lib/domain/text'

function AccountLinks({ onNavigate }: { onNavigate?: () => void }) {
  const { theme, toggleTheme } = useTheme()
  // A lista aparece na barra lateral e na folha da conta: cada uma com o próprio id
  const darkId = useId()
  const { logout } = useAuth()
  const [leaving, setLeaving] = useState(false)
  const row = 'flex items-center gap-3 min-h-14 px-2 rounded-2xl hover:bg-ink/5 active:bg-ink/5 w-full text-left text-[16px] font-medium'

  return (
    <nav className="space-y-1">
      <Link href="/settings" onClick={onNavigate} className={row}>
        <Settings size={20} className="text-muted" /> <span className="flex-1">Ajustes</span> <ChevronRight size={18} className="text-muted" />
      </Link>
      <Link href="/settings?tab=backup" onClick={onNavigate} className={row}>
        <DatabaseBackup size={20} className="text-muted" /> <span className="flex-1">Backup</span> <ChevronRight size={18} className="text-muted" />
      </Link>
      <Link href="/close-day" onClick={onNavigate} className={row}>
        <ClipboardCheck size={20} className="text-muted" /> <span className="flex-1">Fechar o dia</span> <ChevronRight size={18} className="text-muted" />
      </Link>
      <div className={row}>
        <Moon size={20} className="text-muted" /> <label htmlFor={darkId} className="flex-1 cursor-pointer">Modo escuro</label>
        <Switch id={darkId} checked={theme === 'dark'} onChange={toggleTheme} label="Modo escuro" />
      </div>
      <button
        type="button"
        className={`${row} text-red-700 dark:text-red-300`}
        disabled={leaving}
        onClick={async () => { setLeaving(true); await logout() }}
      >
        <LogOut size={20} /> <span className="flex-1">{leaving ? 'Saindo…' : 'Sair da conta'}</span>
      </button>
    </nav>
  )
}

/** Avatar no topo das telas (celular): abre Ajustes, Backup, modo escuro e Sair. */
export function AccountButton({ className }: { className?: string }) {
  const { user } = useAuth()
  const { tenant } = useRefData()
  const [open, setOpen] = useState(false)
  const name = user?.name ?? ''

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`rounded-full p-0.5 active:scale-95 transition ${className ?? ''}`} aria-label={`${initials(name || tenant.name)}: conta, ajustes e sair`}>
        <Avatar name={name || tenant.name} size={44} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={name || 'Conta'} subtitle={<><span className="block font-semibold text-ink">{tenant.name}</span>{user?.email}</>}>
        <AccountLinks onNavigate={() => setOpen(false)} />
      </Sheet>
    </>
  )
}

export { AccountLinks }
