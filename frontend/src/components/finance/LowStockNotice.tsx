'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { ChevronRight, PackageOpen } from 'lucide-react'
import { useInventory } from '@/lib/live'
import { lowStock } from '@/lib/domain/stock'

/** Tela Hoje: produtos que chegaram no número de aviso. Some quando não há nenhum. */
export default function LowStockNotice() {
  const query = useInventory()
  const low = useMemo(() => lowStock(query.data ?? []), [query.data])
  if (low.length === 0) return null
  const names = low.slice(0, 3).map(p => `${p.name} (${p.quantity === 0 ? 'acabou' : p.quantity})`).join(', ')
  return (
    <Link href="/financial?tab=compras" className="card mb-4 p-4 flex items-center gap-3 bg-goldbg text-goldink shadow-none">
      <PackageOpen size={22} className="shrink-0" aria-hidden />
      <span className="flex-1 min-w-0">
        <span className="block font-semibold">{low.length === 1 ? 'Produto acabando' : `${low.length} produtos acabando`}</span>
        <span className="block text-[15px]">{names}{low.length > 3 ? '…' : ''}</span>
      </span>
      <ChevronRight size={18} className="shrink-0" aria-hidden />
    </Link>
  )
}
