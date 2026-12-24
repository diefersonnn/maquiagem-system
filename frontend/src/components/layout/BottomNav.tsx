'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAgendaActions } from '@/components/appointments/AgendaActions'
import { NAV_ITEMS, isActive } from './nav'

/** Barra inferior do celular: Hoje, Agenda, "+" (novo agendamento), Clientes e Caixa. */
export default function BottomNav() {
  const pathname = usePathname() ?? ''
  const { newAppointment } = useAgendaActions()
  const [first, second, third, fourth] = NAV_ITEMS

  const tab = (item: typeof first) => {
    const active = isActive(item, pathname)
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={item.onOpen}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex flex-col items-center justify-center gap-1 min-h-16 min-w-0 text-[13px] font-semibold transition-colors',
          active ? 'text-brand' : 'text-muted',
        )}
      >
        <item.icon size={22} strokeWidth={active ? 2.4 : 1.9} />
        {/* Com a letra aumentada, o nome encurta em vez de invadir o vizinho */}
        <span className="max-w-full truncate px-0.5">{item.label}</span>
      </Link>
    )
  }

  return (
    <nav
      aria-label="Navegação principal"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur border-t border-line pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 max-w-lg mx-auto">
        {tab(first)}
        {tab(second)}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => newAppointment()}
            className="w-14 h-14 -mt-5 rounded-full bg-brand text-onbrand shadow-card flex items-center justify-center active:scale-95 transition ring-4 ring-bg"
            aria-label="Novo agendamento"
          >
            <Plus size={28} strokeWidth={2.4} />
          </button>
        </div>
        {tab(third)}
        {tab(fourth)}
      </div>
    </nav>
  )
}
