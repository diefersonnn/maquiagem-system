'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/hooks/useAuth'
import { useRefData } from '@/lib/refdata'
import { PLATFORM_NAME } from '@/lib/brand'
import { Avatar } from '@/components/ui/bits'
import { useAgendaActions } from '@/components/appointments/AgendaActions'
import { AccountLinks } from './AccountSheet'
import { NAV_ITEMS, isActive } from './nav'

/** Barra lateral do computador: as mesmas quatro abas, o novo agendamento e a conta (com Sair). */
export default function Sidebar() {
  const pathname = usePathname() ?? ''
  const { user } = useAuth()
  const { tenant } = useRefData()
  const { newAppointment } = useAgendaActions()

  return (
    <aside className="hidden lg:flex flex-col w-64 h-dvh fixed left-0 top-0 z-30 bg-card border-r border-line px-4 py-6 overflow-y-auto">
      <Link href="/dashboard" className="flex items-center gap-3 min-h-12 px-2 mb-6">
        <span className="w-10 h-10 rounded-2xl bg-brand text-onbrand flex items-center justify-center font-display text-xl font-semibold shrink-0" aria-hidden>
          {(tenant.name || PLATFORM_NAME)[0].toUpperCase()}
        </span>
        <span className="font-display text-[20px] font-semibold leading-tight line-clamp-2 break-words min-w-0">{tenant.name}</span>
      </Link>

      <button type="button" onClick={() => newAppointment()} className="btn-primary w-full mb-5">
        <Plus size={20} /> Novo agendamento
      </button>

      <nav className="space-y-1" aria-label="Navegação principal">
        {NAV_ITEMS.map(item => {
          const active = isActive(item, pathname)
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={item.onOpen}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 min-h-12 px-3 rounded-2xl text-[16px] font-semibold transition-colors',
                active ? 'bg-soft text-brand' : 'text-ink/80 hover:bg-ink/5',
              )}
            >
              <item.icon size={20} strokeWidth={active ? 2.4 : 1.9} />
              {item.label}
            </Link>
          )
        })}
      </nav>

      <div className="mt-auto pt-6 border-t border-line">
        <div className="flex items-center gap-3 px-2 pb-3">
          <Avatar name={user?.name || tenant.name} size={40} />
          <div className="min-w-0">
            <p className="font-semibold truncate">{user?.name}</p>
            <p className="text-[13px] text-muted truncate">{user?.email}</p>
          </div>
        </div>
        <AccountLinks />
      </div>
    </aside>
  )
}
