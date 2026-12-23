'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { addDays, endOfMonth, endOfYear, format } from 'date-fns'
import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import type { Financial } from '@/types'
import { ErrorState, Loading } from '@/components/ui/bits'
import { useToast } from '@/app/providers'
import { useAppointmentsBetween, useFinancialsBetween, useOpenAppointments } from '@/lib/live'
import { useAppointmentViews, useRefData } from '@/lib/refdata'
import { cn, formatCurrency, heroNumberClass } from '@/lib/utils'
import { groupByName, receivable, sumValues } from '@/lib/domain/finance'
import { round2 } from '@/lib/domain/money'
import { moneyCsv, toCsv } from '@/lib/domain/csv'
import { plural } from '@/lib/domain/text'

const MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const MONTH_LONG = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

/** Topo "redondo" do eixo, perto do maior valor (a metade também fica redonda): 12 mil para 11,2 mil. */
function niceCeil(max: number): number {
  if (max <= 0) return 1000
  const mag = 10 ** Math.floor(Math.log10(max))
  return [1, 1.2, 1.5, 2, 3, 4, 5, 6, 8, 10].map(m => m * mag).find(v => v >= max) ?? 10 * mag
}

/** Valor curto: "500", "2,5 mil" */
function shortNumber(v: number): string {
  if (v < 1000) return String(Math.round(v))
  return `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
}

/** Rótulo do pico: "R$ 11,2 mil" */
function compactMoney(v: number): string {
  return `R$ ${shortNumber(v)}`
}

const plain = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Valor da tabela, sem "R$" (a legenda diz) e sempre com centavos, para as colunas alinharem: "10.040,00" */
function plainMoney(v: number): string {
  return plain.format(v === 0 ? 0 : v) // sem "-0,00"
}

function percent(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : '0%'
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4 min-w-0">
      <p className="text-[14px] text-muted">{label}</p>
      <p className="text-[24px] font-semibold leading-tight mt-1 break-words">{value}</p>
    </div>
  )
}

function Panel({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-5">
      <h3 className="font-semibold text-[17px]">{title}</h3>
      {subtitle && <p className="text-[14px] text-muted">{subtitle}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}

/** Barras horizontais em ordem, uma cor só: nome, barra e valor em cada linha. */
function RankedBars({ rows, total }: { rows: { name: string; value: number }[]; total: number }) {
  const max = rows[0]?.value ?? 0
  return (
    <ul className="space-y-3.5">
      {rows.map(r => (
        <li key={r.name} aria-label={`${r.name}: ${formatCurrency(r.value)}, ${percent(r.value, total)} do total`}>
          <div className="flex items-baseline justify-between gap-3 text-[15px]">
            <span className="truncate">{r.name}</span>
            <span className="font-semibold num shrink-0">{formatCurrency(r.value)}</span>
          </div>
          <div
            className="mt-1.5 h-2.5 rounded-r-[4px] bg-brand"
            style={{ width: `${max > 0 ? Math.max(1, (r.value / max) * 100) : 0}%` }}
            title={`${percent(r.value, total)} do total`}
            aria-hidden
          />
        </li>
      ))}
    </ul>
  )
}

/**
 * Colunas do ano (uma série: o recebido). Sempre mostra os 12 meses; tocar numa coluna abre o mês
 * em detalhe (tocar de novo volta para o ano). Passar o mouse só mostra o valor.
 */
function MonthlyColumns({
  income, expense, selected, onSelect,
}: {
  income: number[]
  expense: number[]
  selected: number | null
  onSelect: (month: number | null) => void
}) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(...income, 0)
  const top = niceCeil(max)
  const peak = max > 0 ? income.indexOf(max) : -1
  const shown = hover ?? selected
  const totalIn = sumValues(income.map(value => ({ value })))
  const totalOut = sumValues(expense.map(value => ({ value })))

  return (
    <div>
      <p className="text-[15px]" aria-live="polite">
        {shown !== null ? (
          <><span className="text-muted">{MONTH_LONG[shown]}</span> <strong className="font-semibold">{formatCurrency(income[shown])}</strong></>
        ) : peak >= 0 ? (
          <><span className="text-muted">Melhor mês: {MONTH_LONG[peak]}</span> <strong className="font-semibold">{formatCurrency(max)}</strong></>
        ) : (
          <span className="text-muted">Nenhuma entrada neste ano.</span>
        )}
      </p>

      {/* Colunas com pelo menos 24 px de largura num celular de 390 px (a tabela abaixo traz os mesmos valores) */}
      <div className="flex mt-2 -mr-2">
        {/* Eixo em reais (o título já diz): marcas redondas, sem linhas tracejadas */}
        <div className="relative w-11 shrink-0 h-[180px] mt-6" aria-hidden>
          {[0, top / 2, top].map(t => (
            <span key={t} className="absolute right-1.5 translate-y-1/2 text-[13px] text-muted num whitespace-nowrap" style={{ bottom: `${(t / top) * 100}%` }}>
              {shortNumber(t)}
            </span>
          ))}
        </div>
        <div className="relative flex-1 min-w-0">
          <div className="relative h-[180px] mt-6">
            {[top / 2, top].map(t => (
              <div key={t} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(t / top) * 100}%` }} aria-hidden />
            ))}
            <div className="absolute inset-x-0 bottom-0 border-t border-muted/40" aria-hidden />
            <div className="absolute inset-0 flex items-end" onPointerLeave={() => setHover(null)}>
              {income.map((v, i) => (
                <button
                  key={i}
                  type="button"
                  className="relative flex-1 h-full flex items-end justify-center px-[1px] outline-none group"
                  onClick={() => onSelect(selected === i ? null : i)}
                  onPointerEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  aria-label={`${MONTH_LONG[i]}: ${formatCurrency(v)} recebidos. Ver o mês em detalhe`}
                  aria-pressed={selected === i}
                >
                  {i === peak && v > 0 && (
                    // Nas pontas o rótulo encosta na borda do gráfico, para não cobrir o eixo nem sair da tela
                    <span
                      aria-hidden
                      className={cn(
                        'absolute px-1 rounded bg-card text-[13px] font-semibold num whitespace-nowrap',
                        i <= 1 ? 'left-0' : i >= 10 ? 'right-0' : 'left-1/2 -translate-x-1/2',
                      )}
                      style={{ bottom: `calc(${(v / top) * 100}% + 4px)` }}
                    >
                      {compactMoney(v)}
                    </span>
                  )}
                  <span
                    className={cn(
                      'block w-full max-w-[24px] rounded-t-[4px] transition-[opacity,background-color] group-hover:opacity-80 group-focus-visible:ring-2 group-focus-visible:ring-ink',
                      selected === null || selected === i ? 'bg-brand' : 'bg-brand/30',
                      v > 0 ? 'min-h-[2px]' : '',
                    )}
                    style={{ height: `${(v / top) * 100}%` }}
                  />
                </button>
              ))}
            </div>
          </div>
          <div className="flex mt-1.5" aria-hidden>
            {MONTH_SHORT.map((m, i) => (
              <span key={m} className={cn('flex-1 text-center text-[13px]', i === shown ? 'font-bold text-ink' : 'text-muted')}>
                {m.charAt(0)}
              </span>
            ))}
          </div>
        </div>
      </div>

      <details className="mt-4">
        <summary className="min-h-12 inline-flex items-center text-brand font-semibold cursor-pointer select-none">Ver como tabela</summary>
        {/* Sem "R$" em cada célula, mês curto e 14 px: cabe num celular de 360 px mesmo com valores de seis dígitos */}
        <div className="overflow-x-auto">
          <table className="w-full text-[14px] mt-1">
            <caption className="text-left text-[13px] text-muted pb-1">Valores em R$</caption>
            <thead>
              <tr className="text-[13px] text-muted">
                <th scope="col" className="text-left font-semibold py-2">Mês</th>
                <th scope="col" className="text-right font-semibold pl-2">Entradas</th>
                <th scope="col" className="text-right font-semibold pl-2">Saídas</th>
                <th scope="col" className="text-right font-semibold pl-2">Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line num">
              {MONTH_LONG.map((m, i) => {
                const balance = round2(income[i] - expense[i])
                return (
                  <tr key={m} className={cn(i === selected && 'font-semibold text-brand')}>
                    <th scope="row" className={cn('text-left py-2', i === selected ? 'font-semibold' : 'font-normal')}>
                      <span aria-hidden>{MONTH_SHORT[i]}</span><span className="sr-only">{m}</span>
                    </th>
                    <td className="text-right pl-2 whitespace-nowrap">{plainMoney(income[i])}</td>
                    <td className="text-right pl-2 whitespace-nowrap">{plainMoney(expense[i])}</td>
                    <td className={cn('text-right pl-2 whitespace-nowrap font-semibold', balance < 0 && 'text-red-700 dark:text-red-300')}>
                      {plainMoney(balance)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot className="num border-t-2 border-line">
              <tr className="font-bold">
                <th scope="row" className="text-left py-2.5">Total</th>
                <td className="text-right pl-2 whitespace-nowrap">{plainMoney(totalIn)}</td>
                <td className="text-right pl-2 whitespace-nowrap">{plainMoney(totalOut)}</td>
                <td className={cn('text-right pl-2 whitespace-nowrap', totalIn - totalOut < 0 && 'text-red-700 dark:text-red-300')}>
                  {plainMoney(round2(totalIn - totalOut))}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </details>
    </div>
  )
}

function downloadCsv(fins: Financial[], fileLabel: string, methodName: (id: string | null) => string) {
  const rows = [...fins]
    .sort((a, b) => a.day.getTime() - b.day.getTime())
    .map(f => [
      format(f.day, 'dd/MM/yyyy'),
      f.type === 'INCOME' ? 'Entrada' : 'Saída',
      f.description,
      f.category ?? '',
      f.paymentMethodId ? methodName(f.paymentMethodId) : '',
      moneyCsv(f.value),
    ])
  const csv = toCsv([['Data', 'Tipo', 'Descrição', 'Categoria', 'Forma de pagamento', 'Valor (R$)'], ...rows])
  // BOM: o Excel reconhece os acentos
  const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `caixa-${fileLabel}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/**
 * Resumo (antigos Relatórios): o ano inteiro com todos os valores e, dentro dele, um mês em detalhe.
 * O ano é lido uma vez; trocar de mês só filtra no aparelho, sem novas leituras do banco.
 */
export default function Summary({
  year, month, now, onYear, onMonth,
}: {
  year: number
  /** Mês em detalhe (0 = janeiro) ou null para o ano todo */
  month: number | null
  now: Date
  onYear: (year: number) => void
  onMonth: (month: number | null) => void
}) {
  const ref = useRefData()
  const { addToast } = useToast()
  const chipsRef = useRef<HTMLDivElement>(null)

  const yearStart = useMemo(() => new Date(year, 0, 1), [year])
  const yearEnd = useMemo(() => endOfYear(yearStart), [yearStart])
  const [start, end] = useMemo((): [Date, Date] => {
    if (month === null) return [yearStart, yearEnd]
    const first = new Date(year, month, 1)
    return [first, endOfMonth(first)]
  }, [year, month, yearStart, yearEnd])

  // Um dia a mais de cada lado: lançamentos antigos gravados à meia-noite em UTC
  const finsQ = useFinancialsBetween(addDays(yearStart, -1), addDays(yearEnd, 1))
  const aptsQ = useAppointmentsBetween(yearStart, yearEnd)
  const openQ = useOpenAppointments()
  const yearApts = useAppointmentViews(aptsQ.data)

  // Mantém o mês escolhido no meio da fileira de meses (medido pela própria fileira: no computador há o menu ao lado)
  useEffect(() => {
    const box = chipsRef.current
    const chip = box?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!box || !chip) return
    const offset = chip.getBoundingClientRect().left - box.getBoundingClientRect().left
    box.scrollTo({ left: box.scrollLeft + offset - (box.clientWidth - chip.offsetWidth) / 2, behavior: 'smooth' })
  }, [month])

  const data = useMemo(() => {
    if (!finsQ.data || !yearApts) return null
    const between = (d: Date, a: Date, b: Date) => d.getTime() >= a.getTime() && d.getTime() <= b.getTime()
    const inScope = (d: Date) => between(d, start, end)
    const yearFins = finsQ.data.filter(f => between(f.day, yearStart, yearEnd))

    const incomeByMonth = Array(12).fill(0) as number[]
    const expenseByMonth = Array(12).fill(0) as number[]
    for (const f of yearFins) {
      const list = f.type === 'INCOME' ? incomeByMonth : expenseByMonth
      list[f.day.getMonth()] = round2(list[f.day.getMonth()] + f.value)
    }

    const fins = yearFins.filter(f => inScope(f.day))
    const incomes = fins.filter(f => f.type === 'INCOME')
    const expenses = fins.filter(f => f.type === 'EXPENSE')
    const apts = yearApts.filter(a => inScope(a.date))
    const done = apts.filter(a => a.status === 'COMPLETED')
    const doneValue = sumValues(done)
    const received = sumValues(incomes)
    const spent = sumValues(expenses)

    const byClient = new Map<string, { name: string; value: number; count: number }>()
    for (const a of done) {
      const key = a.clientId || a.clientLabel
      const entry = byClient.get(key) ?? { name: a.clientLabel, value: 0, count: 0 }
      entry.value = round2(entry.value + a.value)
      entry.count++
      byClient.set(key, entry)
    }

    return {
      fins,
      received,
      spent,
      balance: round2(received - spent),
      toReceive: receivable((openQ.data ?? []).filter(a => inScope(a.date))),
      byMethod: groupByName(incomes, f => ref.methodName(f.paymentMethodId), f => f.value),
      doneCount: done.length,
      average: done.length ? round2(doneValue / done.length) : 0,
      clientsServed: byClient.size,
      newClients: ref.clients.filter(c => c.createdAt && inScope(c.createdAt)).length,
      noShows: apts.filter(a => a.status === 'NO_SHOW').length,
      services: groupByName(done, a => a.serviceLabel, a => a.value),
      topClients: Array.from(byClient.values()).sort((a, b) => b.value - a.value || b.count - a.count).slice(0, 5),
      incomeByMonth,
      expenseByMonth,
    }
  }, [finsQ.data, yearApts, openQ.data, start, end, yearStart, yearEnd, ref])

  const scope = month === null
    ? String(year)
    : `${MONTH_LONG[month].toLowerCase()}${year !== now.getFullYear() ? ` de ${year}` : ''}`
  const fileLabel = month === null ? String(year) : `${year}-${String(month + 1).padStart(2, '0')}`

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between -mx-2">
          <button type="button" className="icon-btn" onClick={() => onYear(year - 1)} aria-label="Ano anterior">
            <ChevronLeft size={22} />
          </button>
          <span className="font-semibold text-[17px] num">{year}</span>
          <button type="button" className="icon-btn" onClick={() => onYear(year + 1)} aria-label="Próximo ano">
            <ChevronRight size={22} />
          </button>
        </div>
        {/* Celular: fileira que rola com o dedo. A partir de 768 px (tablet deitado, computador) os 13 cabem lado a lado */}
        <div
          ref={chipsRef}
          className="scroll-x -mx-4 px-4 sm:mx-0 sm:px-0 mt-1 md:grid md:grid-cols-[auto_repeat(12,minmax(0,1fr))] md:gap-1.5 md:overflow-visible"
          role="group"
          aria-label="Ver o ano todo ou um mês"
        >
          <button type="button" className="chip shrink-0" aria-pressed={month === null} onClick={() => onMonth(null)}>Ano todo</button>
          {MONTH_SHORT.map((m, i) => (
            <button key={m} type="button" className="chip shrink-0 md:px-0" aria-pressed={month === i} onClick={() => onMonth(i)}>
              {/* Sem aria-label: o nome lido é o mesmo da tela, e quem usa comando de voz fala "Jan" */}
              {m}
            </button>
          ))}
        </div>
      </div>

      {finsQ.error || aptsQ.error ? (
        <ErrorState />
      ) : !data ? (
        <Loading className="py-10" />
      ) : (
        <>
          {/* Valores do ano passam fácil de R$ 10 mil: uma linha para cada, como um extrato, nunca quebram no meio */}
          <section className="card p-5" aria-label={`Totais de ${scope}`}>
            <p className="text-[15px] text-muted">Recebido em {scope}</p>
            <p className={cn('font-semibold leading-[1.05] tracking-[-0.02em] break-words', heroNumberClass(formatCurrency(data.received)))}>
              {formatCurrency(data.received)}
            </p>
            <dl className="mt-4 border-t border-line divide-y divide-line text-[15px]">
              <div className="flex items-baseline justify-between gap-3 py-2.5">
                <dt className="text-muted">A receber</dt>
                <dd className="font-semibold num text-goldink">{formatCurrency(data.toReceive)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2.5">
                <dt className="text-muted">Saídas</dt>
                <dd className="font-semibold num">{formatCurrency(data.spent)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 pt-2.5">
                <dt className="text-muted">Saldo</dt>
                <dd className={cn('font-semibold num', data.balance < 0 && 'text-red-700 dark:text-red-300')}>{formatCurrency(data.balance)}</dd>
              </div>
            </dl>
          </section>

          <div className="grid grid-cols-2 gap-2">
            <StatTile label="Atendimentos feitos" value={String(data.doneCount)} />
            <StatTile label="Ticket médio" value={formatCurrency(data.average)} />
            <StatTile label="Pessoas atendidas" value={String(data.clientsServed)} />
            <StatTile label="Novos cadastros" value={String(data.newClients)} />
          </div>
          {data.noShows > 0 && (
            <p className="text-[15px] text-muted">{plural(data.noShows, 'falta marcada', 'faltas marcadas')} em {scope}.</p>
          )}

          <Panel
            title="Recebido por mês"
            subtitle={month === null ? `Entradas do Caixa em ${year}. Toque num mês para ver o detalhe.` : `Entradas do Caixa em ${year}. Toque de novo em ${MONTH_LONG[month].toLowerCase()} para voltar ao ano.`}
          >
            <MonthlyColumns income={data.incomeByMonth} expense={data.expenseByMonth} selected={month} onSelect={onMonth} />
          </Panel>

          <Panel title="Recebido por forma de pagamento" subtitle={data.received > 0 ? `Total ${formatCurrency(data.received)} em ${scope}` : undefined}>
            {data.byMethod.length === 0
              ? <p className="text-[15px] text-muted">Nenhuma entrada em {scope}.</p>
              : <RankedBars rows={data.byMethod} total={data.received} />}
          </Panel>

          <Panel title="Serviços" subtitle={`Atendimentos feitos em ${scope}, do que mais rendeu ao que menos rendeu`}>
            {data.services.length === 0 ? (
              <p className="text-[15px] text-muted">Nenhum atendimento feito em {scope}.</p>
            ) : (
              <table className="w-full text-[15px]">
                <thead>
                  <tr className="text-[13px] text-muted">
                    <th className="text-left font-semibold pb-2">Serviço</th>
                    <th className="text-right font-semibold pb-2 pl-2">Qtd</th>
                    <th className="text-right font-semibold pb-2 pl-2">Total</th>
                    <th className="text-right font-semibold pb-2 pl-2">Média</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line num">
                  {data.services.map(s => (
                    <tr key={s.name}>
                      <td className="py-2.5 pr-2 max-w-0 w-full"><span className="block truncate">{s.name}</span></td>
                      <td className="text-right pl-2">{s.count}</td>
                      <td className="text-right pl-2 font-semibold whitespace-nowrap">{formatCurrency(s.value)}</td>
                      <td className="text-right pl-2 whitespace-nowrap">{formatCurrency(round2(s.value / s.count))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>

          <Panel title="Clientes que mais gastaram" subtitle={`Top 5 de ${scope}`}>
            {data.topClients.length === 0 ? (
              <p className="text-[15px] text-muted">Nenhum atendimento feito em {scope}.</p>
            ) : (
              <table className="w-full text-[15px]">
                <thead>
                  <tr className="text-[13px] text-muted">
                    <th className="text-left font-semibold pb-2">Cliente</th>
                    <th className="text-right font-semibold pb-2 pl-2">Visitas</th>
                    <th className="text-right font-semibold pb-2 pl-2">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line num">
                  {data.topClients.map((c, i) => (
                    <tr key={`${c.name}-${i}`}>
                      <td className="py-2.5 pr-2 max-w-0 w-full"><span className="block truncate">{c.name}</span></td>
                      <td className="text-right pl-2">{c.count}</td>
                      <td className="text-right pl-2 font-semibold whitespace-nowrap">{formatCurrency(c.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>

          <button
            type="button"
            className="btn-outline w-full"
            disabled={data.fins.length === 0}
            onClick={() => {
              downloadCsv(data.fins, fileLabel, ref.methodName)
              addToast('success', `Planilha de ${scope} baixada. Abre no Excel e no Google Planilhas.`)
            }}
          >
            <Download size={20} /> Exportar CSV de {scope}
          </button>
        </>
      )}
    </div>
  )
}
