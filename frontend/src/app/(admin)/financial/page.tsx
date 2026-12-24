'use client'

import { Suspense, useCallback, useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { addDays, addMonths, endOfMonth, format, isSameMonth, startOfMonth } from 'date-fns'
import { ChevronLeft, ChevronRight, Plus, Receipt, Search, ShoppingBag, X } from 'lucide-react'
import type { Financial, FinancialType, InventoryItem } from '@/types'
import PageHeader from '@/components/layout/PageHeader'
import { EmptyState, ErrorState, Loading, Segmented } from '@/components/ui/bits'
import { useAgendaActions } from '@/components/appointments/AgendaActions'
import EntrySheet from '@/components/finance/EntrySheet'
import PurchaseSheet from '@/components/finance/PurchaseSheet'
import Summary from '@/components/finance/Summary'
import { useFinancialsBetween, useInventory, useOpenAppointments } from '@/lib/live'
import { useRefData } from '@/lib/refdata'
import { useDebounced, useNow } from '@/lib/hooks'
import { cn, formatCurrency, heroNumberClass } from '@/lib/utils'
import { monthLabel, relativeDay, toDateInput } from '@/lib/domain/dates'
import { receivable, serviceFromDescription, sumValues } from '@/lib/domain/finance'
import { fullName } from '@/lib/domain/clients'
import { round2 } from '@/lib/domain/money'
import { normalizeText, plural } from '@/lib/domain/text'
import { isLow, products } from '@/lib/domain/stock'
import { takeOneUnit } from '@/lib/firestore'
import { useWrite } from '@/lib/useWrite'

type Tab = 'entradas' | 'saidas' | 'compras' | 'resumo'
const TABS: { value: Tab; label: string }[] = [
  { value: 'entradas', label: 'Entradas' },
  { value: 'saidas', label: 'Saídas' },
  { value: 'compras', label: 'Compras' },
  { value: 'resumo', label: 'Resumo' },
]

/** "2026-12" → 1º de dezembro de 2026; qualquer outra coisa → null */
function parseMonthParam(value: string | null): Date | null {
  const m = /^(\d{4})-(\d{2})$/.exec(value ?? '')
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, 1)
}

function parseYearParam(value: string | null): number | null {
  const m = /^(\d{4})$/.exec(value ?? '')
  return m ? Number(m[1]) : null
}

/** Nas três colunas estreitas, "R$" pode ir para a linha de cima num celular pequeno, em vez de o número quebrar no meio. */
function breakable(money: string): string {
  return money.replace(/[  ]/g, ' ')
}

/** Lançamentos agrupados por dia, do mais recente ao mais antigo. */
function DayGroups({ items, now, expense, onOpen }: { items: Financial[]; now: Date; expense?: boolean; onOpen: (f: Financial) => void }) {
  const ref = useRefData()
  const groups = useMemo(() => {
    const sorted = [...items].sort((a, b) => b.day.getTime() - a.day.getTime() || (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
    const map = new Map<string, Financial[]>()
    for (const f of sorted) {
      const key = toDateInput(f.day)
      map.set(key, [...(map.get(key) ?? []), f])
    }
    return Array.from(map.values())
  }, [items])

  return (
    <div className="space-y-4">
      {groups.map(list => (
        <section key={toDateInput(list[0].day)}>
          <div className="flex items-baseline justify-between px-1 mb-1.5">
            <h2 className="eyebrow">{relativeDay(list[0].day, now)}</h2>
            <span className="text-[14px] text-muted num">{expense ? '− ' : ''}{formatCurrency(sumValues(list))}</span>
          </div>
          <div className="card overflow-hidden divide-y divide-line">
            {list.map(f => {
              // Receita de atendimento: quem pagou em cima, o serviço embaixo
              const client = f.appointmentId && f.clientId ? ref.clientsById.get(f.clientId) : undefined
              const name = client ? fullName(client) : ''
              const service = serviceFromDescription(f.description, name)
              const meta = [
                service,
                f.kind === 'deposit' ? 'sinal' : null,
                f.paymentMethodId ? ref.methodName(f.paymentMethodId) : expense ? null : 'Sem forma definida',
                f.inventoryId ? 'compra' : !f.appointmentId ? f.category ?? 'avulso' : null,
              ].filter(Boolean)
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onOpen(f)}
                  className="flex items-start gap-3 w-full min-h-[64px] px-4 py-2.5 text-left hover:bg-ink/[.03] active:bg-ink/[.06]"
                >
                  <span className="flex-1 min-w-0">
                    <span className="font-semibold leading-snug line-clamp-2 break-words">{service ? name : f.description || 'Sem descrição'}</span>
                    {meta.length > 0 && <span className="text-[14px] text-muted line-clamp-3 break-words">{meta.join(' · ')}</span>}
                  </span>
                  <span className={cn('font-semibold num shrink-0', expense && 'text-ink/80')}>
                    {expense ? '− ' : ''}{formatCurrency(f.value)}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}

/** Produtos com unidades: quanto resta, "Usei 1" e o aviso de que está acabando. */
function Stock({ items }: { items: InventoryItem[] }) {
  const { busy, run } = useWrite()
  const list = useMemo(() => products(items), [items])
  const byId = useMemo(() => new Map(items.map(i => [i.id, i])), [items])
  if (list.length === 0) return null
  return (
    <section aria-labelledby="stock-title" className="mb-2">
      <h2 id="stock-title" className="eyebrow px-1 mb-1.5">Estoque</h2>
      <div className="card overflow-hidden divide-y divide-line">
        {list.map(p => {
          const next = p.nextId ? byId.get(p.nextId) : undefined
          return (
            <div key={p.key} className="flex items-center gap-3 px-4 py-2 min-h-[60px]">
              <span className="flex-1 min-w-0">
                <span className="font-semibold line-clamp-2 break-words">{p.name}</span>
                <span className={cn('block text-[14px]', isLow(p) ? 'text-goldink font-semibold' : 'text-muted')}>
                  {p.quantity === 0 ? 'Acabou' : `${plural(p.quantity, 'unidade', 'unidades')}`}{isLow(p) && p.quantity > 0 ? ' · acabando' : ''}
                </span>
              </span>
              <button
                type="button"
                className="btn-soft min-h-12 px-4 shrink-0"
                disabled={!next || !!busy}
                aria-label={`Usei 1 de ${p.name}`}
                onClick={() => next && run(`use-${p.key}`, () => takeOneUnit(next), `${p.name}: ${plural(p.quantity - 1, 'unidade', 'unidades')}`)}
              >
                Usei 1
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function Purchases({ month, onOpen, onNew }: { month: Date; onOpen: (item: InventoryItem) => void; onNew: () => void }) {
  const query = useInventory()
  const { purchaseCategories } = useRefData().texts
  const [scope, setScope] = useState<'mes' | 'todas'>('mes')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const q = normalizeText(useDebounced(search, 300))

  const all = query.data
  const categories = useMemo(() => {
    const extra = (all ?? []).map(i => i.category).filter((c): c is string => !!c && !purchaseCategories.includes(c))
    return [...purchaseCategories, ...Array.from(new Set(extra))]
  }, [all, purchaseCategories])
  const items = useMemo(() => (all ?? [])
    .filter(i => scope === 'todas' || isSameMonth(i.day, month))
    .filter(i => !category || i.category === category)
    .filter(i => !q || normalizeText(`${i.name} ${i.notes ?? ''}`).includes(q))
    .sort((a, b) => b.day.getTime() - a.day.getTime()), [all, scope, month, category, q])

  if (query.error) return <ErrorState />

  return (
    <div className="space-y-3">
      {all && <Stock items={all} />}
      <div className="flex flex-wrap gap-2">
        <Segmented<'mes' | 'todas'>
          label="Quais compras"
          value={scope}
          onChange={setScope}
          options={[{ value: 'mes', label: 'Neste mês' }, { value: 'todas', label: 'Todas' }]}
          className="flex-1"
        />
        <button type="button" className="btn-soft px-4" onClick={onNew}><Plus size={20} /> Nova</button>
      </div>
      <div className="relative">
        <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
        <input
          type="text"
          enterKeyHint="search"
          className="input pl-12 pr-12"
          placeholder="Buscar produto"
          value={search}
          onChange={e => setSearch(e.target.value)}
          aria-label="Buscar compra"
        />
        {search && (
          <button type="button" className="icon-btn absolute right-0 top-1/2 -translate-y-1/2" onClick={() => setSearch('')} aria-label="Limpar busca">
            <X size={20} />
          </button>
        )}
      </div>
      <div className="scroll-x -mx-4 px-4 sm:mx-0 sm:px-0" role="group" aria-label="Categoria">
        <button type="button" className="chip shrink-0" aria-pressed={category === null} onClick={() => setCategory(null)}>Todas</button>
        {categories.map(c => (
          <button key={c} type="button" className="chip shrink-0" aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}>{c}</button>
        ))}
      </div>

      {!all ? (
        <Loading className="py-10" />
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={ShoppingBag}
            title={all.length === 0 ? 'Nenhuma compra lançada' : 'Nenhuma compra encontrada'}
            text="Cada compra lança a saída no Caixa sozinha."
            action={<button type="button" className="btn-primary" onClick={onNew}><Plus size={20} /> Nova compra</button>}
          />
        </div>
      ) : (
        <>
          <p className="text-[15px] text-muted px-1">
            {plural(items.length, 'compra', 'compras')} · <strong className="text-ink num">{formatCurrency(sumValues(items))}</strong>
          </p>
          <div className="card overflow-hidden divide-y divide-line">
            {items.map(i => (
              <button
                key={i.id}
                type="button"
                onClick={() => onOpen(i)}
                className="flex items-center gap-3 w-full min-h-[64px] px-4 py-2.5 text-left hover:bg-ink/[.03] active:bg-ink/[.06]"
              >
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold line-clamp-2 break-words">{i.name}</span>
                  <span className="block text-[14px] text-muted truncate">
                    {[i.category, format(i.day, 'dd/MM/yyyy')].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="font-semibold num shrink-0">{formatCurrency(i.value)}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function Caixa() {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const now = useNow()
  const { showAppointment } = useAgendaActions()

  const rawTab = params.get('tab')
  const tab: Tab = TABS.some(t => t.value === rawTab) ? (rawTab as Tab) : 'entradas'
  const listTab = tab !== 'resumo'
  const monthKey = params.get('mes')
  const yearKey = params.get('ano')
  // Entradas, Saídas e Compras: um mês (o atual, se a URL não disser outro)
  const month = useMemo(() => parseMonthParam(monthKey) ?? startOfMonth(now), [monthKey, now])
  // Resumo: o ano e, dentro dele, um mês em detalhe (opcional)
  const detailMonth = useMemo(() => (listTab ? null : parseMonthParam(monthKey)), [listTab, monthKey])
  const summaryYear = detailMonth?.getFullYear() ?? parseYearParam(yearKey) ?? now.getFullYear()

  const [entry, setEntry] = useState<{ entry?: Financial; type: FinancialType } | null>(null)
  const [purchase, setPurchase] = useState<{ item?: InventoryItem; itemId?: string; fallback?: Financial } | null>(null)

  /** Grava aba, mês e ano na URL (voltar, recarregar e links levam ao mesmo lugar). */
  const go = useCallback((next: { tab: Tab; month?: Date | null; year?: number | null }) => {
    const qs = new URLSearchParams()
    const today = new Date()
    if (next.tab !== 'entradas') qs.set('tab', next.tab)
    if (next.month) {
      // Nas listas o mês atual fica implícito; no Resumo, "mes" é o mês aberto em detalhe
      if (next.tab === 'resumo' || !isSameMonth(next.month, today)) qs.set('mes', format(next.month, 'yyyy-MM'))
    } else if (next.tab === 'resumo' && next.year && next.year !== today.getFullYear()) {
      qs.set('ano', String(next.year))
    }
    const s = qs.toString()
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false })
  }, [router, pathname])

  const changeTab = (next: Tab) => {
    if (next === tab) return
    // Abre no mês que estava na tela: lê só aquele mês. "Ano todo" fica a um toque
    if (next === 'resumo') go({ tab: next, month })
    else if (tab === 'resumo') go({ tab: next, month: detailMonth ?? (summaryYear === now.getFullYear() ? null : new Date(summaryYear, 11, 1)) })
    else go({ tab: next, month })
  }

  // Um dia a mais de cada lado: lançamentos antigos gravados à meia-noite em UTC aparecem no dia certo
  const monthStart = startOfMonth(month)
  const finsQ = useFinancialsBetween(listTab ? addDays(monthStart, -1) : null, listTab ? addDays(endOfMonth(month), 1) : null)
  const openQ = useOpenAppointments(listTab)

  const totals = useMemo(() => {
    const fins = (finsQ.data ?? []).filter(f => isSameMonth(f.day, month))
    const incomes = fins.filter(f => f.type === 'INCOME')
    const expenses = fins.filter(f => f.type === 'EXPENSE')
    const received = sumValues(incomes)
    const spent = sumValues(expenses)
    return {
      incomes,
      expenses,
      received,
      spent,
      balance: round2(received - spent),
      toReceive: receivable((openQ.data ?? []).filter(a => isSameMonth(a.date, month))),
    }
  }, [finsQ.data, openQ.data, month])

  const openFinancial = (f: Financial) => {
    if (f.appointmentId) showAppointment(f.appointmentId)
    else if (f.inventoryId) setPurchase({ itemId: f.inventoryId, fallback: f })
    else setEntry({ entry: f, type: f.type })
  }

  const loading = finsQ.data === undefined
  const monthName = monthLabel(month, now)

  return (
    <>
      <PageHeader title="Caixa" />
      <Segmented<Tab> label="Seção do Caixa" value={tab} onChange={changeTab} options={TABS} className="mb-4" dense />

      {tab === 'resumo' ? (
        <Summary
          year={summaryYear}
          month={detailMonth ? detailMonth.getMonth() : null}
          now={now}
          onYear={y => go({ tab: 'resumo', year: y, month: detailMonth ? new Date(y, detailMonth.getMonth(), 1) : null })}
          onMonth={m => go({ tab: 'resumo', year: summaryYear, month: m === null ? null : new Date(summaryYear, m, 1) })}
        />
      ) : (
        <>
          <div className="flex items-center justify-between -mx-2 -mt-2">
            <button type="button" className="icon-btn" onClick={() => go({ tab, month: addMonths(month, -1) })} aria-label="Mês anterior">
              <ChevronLeft size={22} />
            </button>
            <span className="min-w-0 text-center font-semibold text-[17px]">{monthName}</span>
            <button type="button" className="icon-btn" onClick={() => go({ tab, month: addMonths(month, 1) })} aria-label="Próximo mês">
              <ChevronRight size={22} />
            </button>
          </div>

          <section className={cn('card p-5 mt-2 mb-4 transition-opacity', loading && 'opacity-60')} aria-label={`Totais de ${monthName}`}>
            <p className="text-[15px] text-muted">Recebido em {monthName.toLowerCase()}</p>
            <p className={cn('font-semibold leading-[1.05] tracking-[-0.02em] break-words', heroNumberClass(formatCurrency(totals.received)))}>
              {formatCurrency(totals.received)}
            </p>
            <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-line">
              <div className="min-w-0">
                <p className="text-[13px] text-muted">A receber</p>
                <p className="font-semibold text-goldink break-words">{breakable(formatCurrency(totals.toReceive))}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[13px] text-muted">Saídas</p>
                <p className="font-semibold break-words">{breakable(formatCurrency(totals.spent))}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[13px] text-muted">Saldo</p>
                <p className={cn('font-semibold break-words', totals.balance < 0 && 'text-red-700 dark:text-red-300')}>{breakable(formatCurrency(totals.balance))}</p>
              </div>
            </div>
          </section>
        </>
      )}

      {tab === 'resumo' ? null : tab === 'compras' ? (
        <Purchases month={month} onOpen={item => setPurchase({ item })} onNew={() => setPurchase({})} />
      ) : finsQ.error ? (
        <ErrorState />
      ) : loading ? (
        <Loading className="py-10" />
      ) : (
        <>
          <button
            type="button"
            className="btn-soft w-full mb-4"
            onClick={() => setEntry({ type: tab === 'saidas' ? 'EXPENSE' : 'INCOME' })}
          >
            <Plus size={20} /> {tab === 'saidas' ? 'Nova saída' : 'Nova entrada'}
          </button>
          {(tab === 'saidas' ? totals.expenses : totals.incomes).length === 0 ? (
            <div className="card">
              <EmptyState
                icon={Receipt}
                title={tab === 'saidas' ? 'Nenhuma saída neste mês' : 'Nenhuma entrada neste mês'}
                text={tab === 'saidas' ? 'Compras lançadas em Compras aparecem aqui.' : 'Atendimentos marcados como Feito entram aqui sozinhos.'}
              />
            </div>
          ) : (
            <DayGroups
              items={tab === 'saidas' ? totals.expenses : totals.incomes}
              now={now}
              expense={tab === 'saidas'}
              onOpen={openFinancial}
            />
          )}
        </>
      )}

      {entry && <EntrySheet entry={entry.entry} type={entry.type} onClose={() => setEntry(null)} />}
      {purchase && (
        <PurchaseSheet
          item={purchase.item}
          itemId={purchase.itemId}
          onClose={() => setPurchase(null)}
          onMissing={() => {
            const f = purchase.fallback
            setPurchase(null)
            if (f) setEntry({ entry: f, type: f.type })
          }}
        />
      )}
    </>
  )
}

export default function FinancialPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Caixa />
    </Suspense>
  )
}
