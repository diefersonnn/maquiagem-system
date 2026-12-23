import { clearClientSearch } from '@/lib/clientSearch'
import { CalendarDays, Home, Users, Wallet, type LucideIcon } from 'lucide-react'

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  /** Outras rotas que acendem o mesmo item */
  match: string[]
  /** Ao tocar no item, além de abrir a tela */
  onOpen?: () => void
}

/** Quatro abas: Hoje, Agenda, Clientes e Caixa (Compras e Relatórios moram no Caixa). */
export const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Hoje', icon: Home, match: ['/dashboard', '/close-day'] },
  { href: '/schedule', label: 'Agenda', icon: CalendarDays, match: ['/schedule'] },
  { href: '/clients', label: 'Clientes', icon: Users, match: ['/clients', '/cliente'], onOpen: clearClientSearch },
  { href: '/financial', label: 'Caixa', icon: Wallet, match: ['/financial', '/inventory', '/reports'] },
]

export function isActive(item: NavItem, pathname: string) {
  return item.match.some(m => pathname === m || pathname.startsWith(`${m}/`))
}
