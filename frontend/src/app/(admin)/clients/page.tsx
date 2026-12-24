'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Cake, ChevronLeft, ChevronRight, Search, Tag, UserPlus, Users, X } from 'lucide-react'
import type { Client } from '@/types'
import PageHeader from '@/components/layout/PageHeader'
import { Avatar, EmptyState, ErrorState, Loading } from '@/components/ui/bits'
import ClientContact from '@/components/clients/ClientContact'
import ClientFormSheet from '@/components/clients/ClientFormSheet'
import MessageButton from '@/components/clients/MessageButton'
import { useOpenAppointments } from '@/lib/live'
import { useRefData } from '@/lib/refdata'
import { recountVisits } from '@/lib/firestore'
import { needsRecount } from '@/lib/domain/visits'
import { useDebounced, useNow } from '@/lib/hooks'
import { clearClientSearch, setClientSearch, useClientSearch } from '@/lib/clientSearch'
import { cn } from '@/lib/utils'
import {
  WIN_BACK_DAYS, birthdaysInMonth, fullName, matchesClient, parseBirthday, searchClients, visitStats, winBackList,
} from '@/lib/domain/clients'
import { fillTemplate } from '@/lib/domain/messages'
import { normalizeText, onlyDigits, plural } from '@/lib/domain/text'
import { hasTag, sameTag, tagCounts } from '@/lib/domain/tags'
import { memo } from 'react'

type Filter = 'todas' | 'voltar' | 'aniversario' | 'etiqueta'

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

function ClientLink({ client, children, className, avatar = true }: { client: Client; children?: React.ReactNode; className?: string; avatar?: boolean }) {
  return (
    <Link href={`/cliente?id=${client.id}`} className={cn('flex items-center gap-3 min-w-0 flex-1 min-h-[64px] py-2', className)}>
      {avatar && <Avatar name={fullName(client)} size={40} />}
      <span className="min-w-0 flex-1">
        <span className="font-semibold line-clamp-2 break-words">{fullName(client)}</span>
        {children ?? <ClientContact client={client} className="text-[14px] text-muted" />}
      </span>
    </Link>
  )
}

/** Quantos nomes aparecem de cada vez: desenhar milhares de uma vez travava o celular por segundos. */
const PAGE = 100

/** Memo: digitar na busca muda a tela de cima a cada letra, e a lista só precisa mudar com a busca pronta. */
const AllClients = memo(function AllClients({ query, month }: { query: string; month: number }) {
  const ref = useRefData()
  const list = useMemo(() => searchClients(ref.clients, query), [ref.clients, query])
  // Volta ao começo a cada busca (a lista recebe key={query})
  const [shown, setShown] = useState(PAGE)
  const visible = useMemo(() => list.slice(0, shown), [list, shown])
  const more = list.length - visible.length

  // Perto do fim da lista, desenha mais (o botão "Mostrar mais" faz o mesmo para quem usa teclado)
  const watchEnd = (el: HTMLDivElement | null) => {
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) setShown(n => n + PAGE * 2)
    }, { rootMargin: '600px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }

  // Sem busca: em ordem alfabética, com a letra inicial separando os grupos
  const groups = useMemo(() => {
    if (query.trim()) return [{ letter: '', items: visible }]
    const map = new Map<string, Client[]>()
    for (const c of visible) {
      const letter = normalizeText(fullName(c)).charAt(0).toUpperCase() || '#'
      const key = /[A-Z]/.test(letter) ? letter : '#'
      map.set(key, [...(map.get(key) ?? []), c])
    }
    return Array.from(map, ([letter, items]) => ({ letter, items }))
  }, [visible, query])

  if (list.length === 0) {
    return (
      <div className="card">
        <EmptyState icon={Search} title="Ninguém encontrado" text="Busque pelo nome, pelo @ do Instagram ou pelo telefone." />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {groups.map(g => (
        <section key={g.letter || 'busca'} aria-label={g.letter ? `Letra ${g.letter}` : 'Resultado da busca'}>
          {g.letter && <h2 className="eyebrow px-1 mb-1.5">{g.letter}</h2>}
          <div className="card divide-y divide-line">
            {g.items.map(c => (
              <div key={c.id} className="flex items-center gap-2 px-4">
                <ClientLink client={c} />
                {parseBirthday(c.birthday)?.month === month && <Cake size={18} className="text-brand shrink-0" aria-label="Faz aniversário este mês" />}
                <ChevronRight size={18} className="text-muted shrink-0" aria-hidden />
              </div>
            ))}
          </div>
        </section>
      ))}
      {more > 0 && (
        <div ref={watchEnd} key={shown} className="flex justify-center">
          <button type="button" className="btn-ghost text-brand" onClick={() => setShown(n => n + PAGE * 2)}>
            Mostrar mais ({plural(more, 'cadastro', 'cadastros')})
          </button>
        </div>
      )}
    </div>
  )
})

function WinBack({ query, now }: { query: string; now: Date }) {
  const ref = useRefData()
  // A contagem pronta (settings/visitas) basta. Só lê todos os atendimentos feitos quando ela
  // nunca foi feita ou tem mais de um mês, e grava o resultado para as próximas aberturas.
  const recount = ref.ready && needsRecount(ref.visits, now)
  const open = useOpenAppointments()
  const [counted, setCounted] = useState<{ stats: ReturnType<typeof visitStats> | null; failed: boolean }>({ stats: null, failed: false })
  const support = ref.support
  useEffect(() => {
    if (!recount) return
    let alive = true
    recountVisits(!support).then(
      stats => { if (alive) setCounted({ stats, failed: false }) },
      err => { console.error('Contagem de visitas falhou', err); if (alive) setCounted({ stats: null, failed: true }) },
    )
    return () => { alive = false }
  }, [recount, support])
  const stats = !ref.ready ? null : recount ? counted.stats : ref.visits?.stats ?? null

  const list = useMemo(() => {
    if (!stats || !open.data) return null
    const scheduled = new Set(open.data.filter(a => a.date.getTime() >= now.getTime()).map(a => a.clientId))
    return winBackList(ref.clients, stats, now, { exclude: scheduled })
      .filter(x => matchesClient(x.client, query))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats, open.data, ref.clients, query, now.toDateString()])

  if (counted.failed || open.error) return <ErrorState />
  if (!list) return <Loading className="py-10" />

  return (
    <>
      <p className="text-[15px] text-muted mb-3">
        Sem visita há {WIN_BACK_DAYS} dias ou mais e sem horário marcado. Quem sumiu há menos tempo vem primeiro: é mais fácil de voltar.
      </p>
      {list.length === 0 ? (
        <div className="card"><EmptyState icon={Users} title="Ninguém para chamar agora" text="Todo mundo veio há pouco tempo ou já tem horário." /></div>
      ) : (
        <div className="card divide-y divide-line">
          {list.map(({ client, stats, days }) => (
            <div key={client.id} className="flex items-center gap-2 px-4">
              <ClientLink client={client}>
                <span className="block text-[14px] text-muted">
                  {plural(stats.count, 'visita', 'visitas')} · há {days} dias
                </span>
              </ClientLink>
              <MessageButton
                client={client}
                message={fillTemplate(ref.settings.winBackTemplate, { nome: client.firstName })}
                label="Chamar"
                className="px-4 shrink-0"
              />
            </div>
          ))}
        </div>
      )}
    </>
  )
}

/** Quem tem a etiqueta, com a mesma mensagem pronta para mandar uma pessoa por vez. */
function Tagged({ tag, query }: { tag: string; query: string }) {
  const ref = useRefData()
  const [message, setMessage] = useState('Oi, {nome}! ')
  const list = useMemo(() => ref.clients.filter(c => hasTag(c, tag) && matchesClient(c, query)), [ref.clients, tag, query])

  return (
    <>
      <div className="card p-4 mb-3 space-y-2">
        <label htmlFor="tag-message" className="font-semibold block">Mensagem para quem tem “{tag}”</label>
        <textarea id="tag-message" className="input py-3 min-h-[88px]" value={message} onChange={e => setMessage(e.target.value)} />
        <p className="hint mt-0">{'{nome}'} vira o primeiro nome de cada pessoa. O app abre uma conversa por vez: nada é enviado sozinho.</p>
      </div>
      {list.length === 0 ? (
        <div className="card"><EmptyState icon={Tag} title="Ninguém com esta etiqueta" text="Ponha etiquetas em Editar, no cadastro de cada pessoa." /></div>
      ) : (
        <div className="card divide-y divide-line">
          {list.map(c => (
            <div key={c.id} className="flex items-center gap-2 px-4">
              <ClientLink client={c} />
              <MessageButton client={c} message={fillTemplate(message, { nome: c.firstName })} label="Enviar" className="px-4 shrink-0" />
            </div>
          ))}
        </div>
      )}
    </>
  )
}

/** "É hoje", "Amanhã", "Daqui a 5 dias" ou "Já passou" (só no mês atual). */
function birthdayHint(day: number, month: number, now: Date): string | null {
  if (month !== now.getMonth() + 1) return null
  const diff = day - now.getDate()
  if (diff === 0) return 'É hoje'
  if (diff === 1) return 'Amanhã'
  return diff > 1 ? `Daqui a ${diff} dias` : 'Já passou'
}

function Birthdays({ query, now }: { query: string; now: Date }) {
  const ref = useRefData()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const list = useMemo(
    () => birthdaysInMonth(ref.clients, month).filter(x => matchesClient(x.client, query)),
    [ref.clients, month, query],
  )
  const today = now.getMonth() + 1 === month ? now.getDate() : null

  return (
    <>
      <div className="flex items-center justify-between -mx-2 mb-2">
        <button type="button" className="icon-btn" onClick={() => setMonth(m => (m === 1 ? 12 : m - 1))} aria-label="Mês anterior">
          <ChevronLeft size={22} />
        </button>
        <span className="font-semibold">{MONTHS[month - 1]}</span>
        <button type="button" className="icon-btn" onClick={() => setMonth(m => (m === 12 ? 1 : m + 1))} aria-label="Próximo mês">
          <ChevronRight size={22} />
        </button>
      </div>
      {list.length === 0 ? (
        <div className="card">
          <EmptyState icon={Cake} title="Nenhum aniversário neste mês" text="Anote o aniversário na ficha de cada cliente (Editar › Aniversário)." />
        </div>
      ) : (
        <div className="card divide-y divide-line">
          {list.map(({ client, day }) => {
            const hint = birthdayHint(day, month, now)
            return (
              <div key={client.id} className="flex items-center gap-3 px-4">
                <span className={cn(
                  'w-11 shrink-0 text-center rounded-xl py-1 font-bold num',
                  day === today ? 'bg-brand text-onbrand' : 'bg-soft text-brand',
                )}>
                  {String(day).padStart(2, '0')}
                </span>
                <ClientLink client={client} avatar={false}>
                  {hint ? <span className={cn('block text-[14px]', day === today ? 'text-brand font-semibold' : 'text-muted')}>{hint}</span> : undefined}
                </ClientLink>
                <MessageButton
                  client={client}
                  message={fillTemplate(ref.settings.birthdayTemplate, { nome: client.firstName })}
                  label="Parabéns"
                  className="px-4 shrink-0"
                />
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

function ClientsPage() {
  const ref = useRefData()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const now = useNow()
  const search = useClientSearch()
  const [creating, setCreating] = useState(false)
  const query = useDebounced(search, 300)

  const raw = params.get('filtro')
  const tags = useMemo(() => tagCounts(ref.clients), [ref.clients])
  const tagParam = params.get('etiqueta')
  const tag = tagParam ? tags.find(t => sameTag(t.tag, tagParam))?.tag ?? tagParam : null
  const filter: Filter = tag ? 'etiqueta' : raw === 'voltar' || raw === 'aniversario' ? raw : 'todas'
  const setFilter = (f: Filter) => router.replace(f === 'todas' ? pathname : `${pathname}?filtro=${f}`, { scroll: false })
  const setTag = (t: string) => router.replace(`${pathname}?etiqueta=${encodeURIComponent(t)}`, { scroll: false })
  const month = now.getMonth() + 1
  const birthdayCount = useMemo(() => birthdaysInMonth(ref.clients, month).length, [ref.clients, month])

  const chips: { value: Filter; label: string }[] = [
    { value: 'todas', label: `Cadastros · ${ref.clients.length}` },
    { value: 'voltar', label: 'Chamar de volta' },
    { value: 'aniversario', label: `Aniversariantes · ${birthdayCount}` },
  ]

  return (
    <>
      <PageHeader
        title="Clientes"
        actions={
          <button type="button" className="btn-soft px-4" onClick={() => setCreating(true)}>
            <UserPlus size={20} /> Cadastrar
          </button>
        }
      />

      <div className="relative">
        <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
        <input
          type="text"
          enterKeyHint="search"
          className="input pl-12 pr-12"
          placeholder="Nome, @ ou telefone"
          value={search}
          onChange={e => setClientSearch(e.target.value)}
          inputMode={onlyDigits(search).length > 2 && !/[a-z]/i.test(search) ? 'tel' : 'text'}
          aria-label="Buscar cliente"
          autoComplete="off"
        />
        {search && (
          <button type="button" className="icon-btn absolute right-0 top-1/2 -translate-y-1/2" onClick={clearClientSearch} aria-label="Limpar busca">
            <X size={20} />
          </button>
        )}
      </div>

      <div className="scroll-x -mx-4 px-4 sm:mx-0 sm:px-0 mt-3 mb-4" role="group" aria-label="Filtro">
        {chips.map(c => (
          <button key={c.value} type="button" className="chip shrink-0" aria-pressed={filter === c.value} onClick={() => setFilter(c.value)}>
            {c.label}
          </button>
        ))}
        {tags.map(t => (
          <button
            key={t.tag}
            type="button"
            className="chip shrink-0"
            aria-pressed={filter === 'etiqueta' && sameTag(t.tag, tag ?? '')}
            onClick={() => (filter === 'etiqueta' && sameTag(t.tag, tag ?? '') ? setFilter('todas') : setTag(t.tag))}
          >
            <Tag size={16} aria-hidden /> {t.tag} · {t.count}
          </button>
        ))}
      </div>

      {!ref.clientsReady ? (
        <Loading />
      ) : ref.clients.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Users}
            title="Nenhum cadastro ainda"
            text="Cadastre aqui ou direto no novo agendamento."
            action={
              <div className="flex flex-col items-center gap-2">
                <button type="button" className="btn-primary" onClick={() => setCreating(true)}><UserPlus size={20} /> Cadastrar cliente</button>
                <Link href="/settings?tab=importar" className="btn-ghost text-brand">Importar do celular</Link>
              </div>
            }
          />
        </div>
      ) : filter === 'voltar' ? (
        <WinBack query={query} now={now} />
      ) : filter === 'etiqueta' && tag ? (
        <Tagged tag={tag} query={query} />
      ) : filter === 'aniversario' ? (
        <Birthdays query={query} now={now} />
      ) : (
        <AllClients key={query} query={query} month={month} />
      )}

      {creating && (
        <ClientFormSheet onClose={() => setCreating(false)} onSaved={id => router.push(`/cliente?id=${id}`)} />
      )}
    </>
  )
}

export default function ClientsPageWrapper() {
  return (
    <Suspense fallback={<Loading />}>
      <ClientsPage />
    </Suspense>
  )
}
