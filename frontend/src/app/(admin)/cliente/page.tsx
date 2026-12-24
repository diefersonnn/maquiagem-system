'use client'

import { Suspense, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, CalendarPlus, Cake, Download, EyeOff, Pencil, Sparkles, Trash2, UserX } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { EmptyState, ErrorState, Loading, SectionTitle } from '@/components/ui/bits'
import AppointmentRow from '@/components/appointments/AppointmentRow'
import { useAgendaActions } from '@/components/appointments/AgendaActions'
import ClientNotes from '@/components/clients/ClientNotes'
import ClientPackages from '@/components/clients/ClientPackages'
import ClientContact from '@/components/clients/ClientContact'
import ClientFormSheet from '@/components/clients/ClientFormSheet'
import MessageButton from '@/components/clients/MessageButton'
import { useClientAppointments } from '@/lib/live'
import { useAppointmentViews, useRefData } from '@/lib/refdata'
import { anonymizeClient, deleteClient } from '@/lib/firestore'
import { useNow } from '@/lib/hooks'
import { clearClientSearch } from '@/lib/clientSearch'
import { useWrite } from '@/lib/useWrite'
import { formatCurrency } from '@/lib/utils'
import { WIN_BACK_DAYS, formatBirthday, fullName, isBirthdayToday, visitStats } from '@/lib/domain/clients'
import { daysBetween } from '@/lib/domain/dates'
import { fillTemplate } from '@/lib/domain/messages'
import { isOpen } from '@/lib/domain/status'
import { HoldButton } from '@/components/ui/HoldButton'
import { REMOVED_NAME } from '@/lib/domain/anonymize'
import { clientDataFileName, clientDataText } from '@/lib/domain/clientData'
import { downloadText } from '@/lib/backup'
import { useToast } from '@/app/providers'
import { useGoogleConnected } from '@/components/layout/GoogleSync'
import { removeFromGoogle } from '@/lib/googleCalendar'
import { oldEventIds } from '@/lib/domain/googleSync'

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="card px-2 py-3.5 text-center min-w-0">
      <p className="text-[20px] font-semibold leading-tight break-words">{value}</p>
      <p className="text-[13px] text-muted mt-0.5">{label}</p>
    </div>
  )
}

function FichaRow({ label, children, warn }: { label: string; children: React.ReactNode; warn?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <span className="text-muted shrink-0">{label}</span>
      <span className={`text-right font-medium min-w-0 break-words whitespace-pre-line ${warn ? 'text-goldink' : ''}`}>{children}</span>
    </div>
  )
}

function ClientProfile() {
  const params = useSearchParams()
  const router = useRouter()
  const id = params.get('id') ?? ''
  const ref = useRefData()
  const now = useNow()
  const { newAppointment, showAppointment } = useAgendaActions()
  const { busy, run } = useWrite()
  const { addToast } = useToast()
  const google = useGoogleConnected()
  const [editing, setEditing] = useState(false)

  const client = ref.clientsById.get(id) ?? null
  const query = useClientAppointments(id || null)
  const views = useAppointmentViews(query.data)

  const info = useMemo(() => {
    const all = [...(views ?? [])].sort((a, b) => b.date.getTime() - a.date.getTime())
    const stats = visitStats(all).get(id) ?? { count: 0, total: 0, last: null }
    const isUpcoming = (a: (typeof all)[number]) => isOpen(a.status) && a.date.getTime() >= now.getTime()
    // Os próximos aparecem na seção de cima; o histórico fica com o resto, do mais recente ao mais antigo
    const upcoming = all.filter(isUpcoming).reverse()
    const history = all.filter(a => !isUpcoming(a))
    const daysAway = stats.last ? daysBetween(stats.last, now) : null
    return { all, history, stats, upcoming, daysAway }
  }, [views, id, now])

  const back = () => (window.history.length > 1 ? router.back() : router.push('/clients'))
  const backButton = (
    <button type="button" className="icon-btn -ml-3 mt-1" onClick={back} aria-label="Voltar">
      <ArrowLeft size={22} />
    </button>
  )

  if (!id || (ref.clientsReady && !client)) {
    return (
      <>
        <PageHeader before={backButton} title="Cliente" />
        <div className="card">
          <EmptyState
            icon={UserX}
            title="Cadastro não encontrado"
            text="O cadastro pode ter sido excluído."
            action={<Link href="/clients" onClick={clearClientSearch} className="btn-primary">Ver clientes</Link>}
          />
        </div>
      </>
    )
  }
  if (!client) return <Loading />

  const { all, history, stats, upcoming, daysAway } = info
  const winBack = daysAway !== null && daysAway >= WIN_BACK_DAYS && upcoming.length === 0
  const winBackMessage = fillTemplate(ref.settings.winBackTemplate, { nome: client.firstName })
  const birthdayToday = isBirthdayToday(client.birthday, now)
  const hasFicha = !!(client.skinType || client.allergies || client.preferences || client.birthday || client.notes)

  return (
    <>
      <PageHeader before={backButton} title={fullName(client) || 'Cliente'} />
      <div className="-mt-3 mb-4">
        <ClientContact client={client} className="text-[16px] text-muted" iconSize={18} />
        {!!client.tags?.length && (
          <ul className="flex flex-wrap gap-1.5 mt-2" aria-label="Etiquetas">
            {client.tags.map(t => (
              <li key={t}>
                <Link href={`/clients?etiqueta=${encodeURIComponent(t)}`} onClick={clearClientSearch} className="inline-flex items-center min-h-8 px-3 rounded-full bg-soft text-brand text-[14px] font-semibold">
                  {t}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <MessageButton
          client={client}
          message={birthdayToday ? fillTemplate(ref.settings.birthdayTemplate, { nome: client.firstName }) : winBack ? winBackMessage : undefined}
          className="px-3"
        />
        <button type="button" className="btn-primary px-3" onClick={() => newAppointment({ clientId: client.id })}>
          <CalendarPlus size={20} /> Agendar
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 mt-4">
        <Stat value={String(stats.count)} label={stats.count === 1 ? 'visita' : 'visitas'} />
        <Stat value={formatCurrency(stats.total)} label="no total" />
        <Stat
          value={daysAway === null ? '-' : daysAway === 0 ? 'Hoje' : String(daysAway)}
          label={daysAway === null ? 'nenhuma visita' : daysAway === 0 ? 'última visita' : daysAway === 1 ? 'dia sem vir' : 'dias sem vir'}
        />
      </div>

      {birthdayToday && (
        <div className="card mt-4 p-4 flex items-center gap-3 bg-soft shadow-none">
          <Cake size={22} className="text-brand shrink-0" />
          <p className="flex-1 font-semibold">Hoje é aniversário!</p>
        </div>
      )}

      {winBack && (
        <div className="card mt-4 p-4 bg-goldbg text-goldink shadow-none">
          <p className="font-semibold flex items-center gap-2"><Sparkles size={20} /> Boa hora para chamar de volta</p>
          <p className="text-[15px] mt-1">Faz {daysAway} dias desde a última visita e não há horário marcado.</p>
          <MessageButton client={client} message={winBackMessage} label="Mandar mensagem" className="mt-3" variant="primary" />
        </div>
      )}

      {upcoming.length > 0 && (
        <>
          <SectionTitle>{upcoming.length === 1 ? 'Próximo atendimento' : 'Próximos atendimentos'}</SectionTitle>
          <div className="card overflow-hidden divide-y divide-line">
            {upcoming.map(a => <AppointmentRow key={a.id} apt={a} now={now} showDay hideClient onOpen={() => showAppointment(a.id)} />)}
          </div>
        </>
      )}

      <SectionTitle
        action={
          <button type="button" className="text-brand font-semibold min-h-12 px-1 inline-flex items-center gap-1.5" onClick={() => setEditing(true)}>
            <Pencil size={17} /> Editar
          </button>
        }
      >
        Ficha
      </SectionTitle>
      {hasFicha ? (
        <div className="card divide-y divide-line">
          {client.allergies && <FichaRow label="Alergias" warn>{client.allergies}</FichaRow>}
          {client.skinType && <FichaRow label="Pele">{client.skinType}</FichaRow>}
          {client.preferences && <FichaRow label="Preferências">{client.preferences}</FichaRow>}
          {client.birthday && <FichaRow label="Aniversário">{formatBirthday(client.birthday)}</FichaRow>}
          {client.notes && <FichaRow label="Observações">{client.notes}</FichaRow>}
        </div>
      ) : (
        <p className="card p-4 text-[15px] text-muted">
          Ficha vazia. Anote pele, alergias, preferências e aniversário em Editar.
        </p>
      )}

      {!client.anonymizedAt && <ClientPackages client={client} appointments={query.data} now={now} />}

      {!client.anonymizedAt && <ClientNotes client={client} />}

      <SectionTitle>Histórico</SectionTitle>
      {query.error ? (
        <ErrorState />
      ) : !views ? (
        <Loading className="py-8" />
      ) : history.length === 0 ? (
        <p className="card p-4 text-[15px] text-muted">{upcoming.length ? 'Nenhum atendimento anterior.' : 'Nenhum atendimento ainda.'}</p>
      ) : (
        <div className="card overflow-hidden divide-y divide-line">
          {history.map(a => <AppointmentRow key={a.id} apt={a} now={now} showDay="date" hideClient onOpen={() => showAppointment(a.id)} />)}
        </div>
      )}

      {views && all.length === 0 && (
        <HoldButton
          className="btn-danger w-full mt-6"
          disabled={!!busy}
          busy={busy === 'delete'}
          hint={`Segure o botão para excluir o cadastro de ${fullName(client)}. Não dá para desfazer.`}
          onConfirm={async () => {
            if (!await run('delete', () => deleteClient(client.id), 'Cadastro excluído')) return
            clearClientSearch() // era o nome de quem acabou de sair
            router.replace('/clients')
          }}
        >
          <Trash2 size={18} /> Excluir cadastro
        </HoldButton>
      )}

      {views && !client.anonymizedAt && (
        <section className="mt-8 space-y-2">
          <button
            type="button"
            className="btn-soft w-full"
            onClick={() => downloadText(clientDataFileName(client, now), clientDataText(client, all.map(a => ({
              date: a.date, serviceLabel: a.serviceLabel, status: a.status, value: a.value, deposit: a.deposit,
              paymentLabel: a.paymentMethod?.name ?? null, notes: a.notes,
            })), ref.tenant.name, now))}
          >
            <Download size={18} /> Baixar os dados desta pessoa
          </button>
          <p className="hint">Um arquivo de texto com tudo o que está anotado aqui, para entregar se ela pedir.</p>
        </section>
      )}

      {views && all.length > 0 && !client.anonymizedAt && (
        <section className="mt-8 space-y-2">
          <HoldButton
            className="btn-outline w-full text-red-600 dark:text-red-400"
            disabled={!!busy}
            busy={busy === 'anonymize'}
            hint={`Segure o botão para anonimizar o cadastro de ${fullName(client)}. Não dá para desfazer.`}
            onConfirm={async () => {
              if (!(await run('anonymize', () => anonymizeClient(client), 'Cadastro anonimizado'))) return
              clearClientSearch()
              // No Google, os eventos antigos ainda têm o nome dela; os de ontem em diante vão de novo sem o nome
              const old = google ? oldEventIds(all, new Date()) : []
              if (old.length) {
                removeFromGoogle(old).catch(() => addToast('error', 'Os atendimentos antigos dela não saíram do Google Agenda. Apague-os por lá.'))
              }
            }}
          >
            <EyeOff size={18} /> Anonimizar cadastro
          </HoldButton>
          <p className="hint">
            Para quando a cliente pede para apagar os dados dela. Saem o nome, o contato, a ficha, as anotações e as observações,
            também dos atendimentos. Os valores continuam no Caixa, como &quot;{REMOVED_NAME}&quot;.
            {google && ' No Google Agenda, os atendimentos antigos dela são apagados e os próximos ficam sem o nome.'}
          </p>
        </section>
      )}

      {editing && <ClientFormSheet client={client} onClose={() => setEditing(false)} />}
    </>
  )
}

export default function ClientProfilePage() {
  return (
    <Suspense fallback={<Loading />}>
      <ClientProfile />
    </Suspense>
  )
}
