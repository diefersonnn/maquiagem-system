'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { addDays, endOfDay, startOfDay } from 'date-fns'
import { CalendarCheck, RefreshCw } from 'lucide-react'
import { useToast } from '@/app/providers'
import { ErrorState, Loading, Segmented } from '@/components/ui/bits'
import { GOOGLE_CHANGED } from '@/components/layout/GoogleSync'
import { errorMessage } from '@/lib/firestore'
import { useAppointmentsBetween } from '@/lib/live'
import { useAppointmentViews, useRefData } from '@/lib/refdata'
import {
  chooseGoogleCalendar, confirmGoogle, disconnectGoogle, forgetSent, loadGoogle, loadGoogleCalendars, pushToGoogle,
  startGoogleConnect, type GoogleCalendarOption, type GoogleState, type ShowInEvent,
} from '@/lib/googleCalendar'
import { SYNC_FUTURE_DAYS, SYNC_PAST_DAYS } from '@/lib/domain/googleSync'
import { plural } from '@/lib/domain/text'

const RETRY = 'O servidor não respondeu. Tente de novo daqui a pouco.'

/** Por que a volta do Google não conectou. */
const RETURN_ERRORS: Record<string, string> = {
  expirou: 'A conexão demorou demais. Tente de novo.',
  recusado: 'A conexão foi cancelada no Google.',
  'sem-permissao': 'Para conectar, marque no Google a permissão de ver e editar eventos.',
  erro: 'O Google não respondeu. Tente de novo daqui a pouco.',
}

const changed = () => window.dispatchEvent(new Event(GOOGLE_CHANGED))

function Connected({ state, onChange }: { state: GoogleState; onChange: (s: GoogleState) => void }) {
  const ref = useRefData()
  const { addToast } = useToast()
  const [calendars, setCalendars] = useState<GoogleCalendarOption[] | null>(null)
  const [calendarError, setCalendarError] = useState('')
  const [busy, setBusy] = useState<'save' | 'sync' | 'off' | null>(null)
  const [today] = useState(() => startOfDay(new Date()))
  const query = useAppointmentsBetween(addDays(today, -SYNC_PAST_DAYS), endOfDay(addDays(today, SYNC_FUTURE_DAYS)))
  const views = useAppointmentViews(query.data)

  const loadCalendars = useCallback(() => {
    setCalendarError('')
    loadGoogleCalendars().then(r => setCalendars(r.agendas), err => setCalendarError(errorMessage(err, RETRY)))
  }, [])
  useEffect(loadCalendars, [loadCalendars])

  const save = async (agenda: string, mostrar: ShowInEvent) => {
    const name = calendars?.find(c => c.id === agenda)?.nome ?? ''
    setBusy('save')
    try {
      onChange(await chooseGoogleCalendar(agenda, name, mostrar))
      // Agenda nova ou outro título: tudo vai de novo
      forgetSent()
      changed()
      addToast('success', 'Salvo. Os atendimentos vão para o Google em instantes.')
    } catch (err) {
      addToast('error', errorMessage(err, RETRY))
    } finally {
      setBusy(null)
    }
  }

  const syncNow = async () => {
    if (!views) return
    setBusy('sync')
    try {
      forgetSent()
      const { done, failed } = await pushToGoogle(views, ref.settings.intervalMinutes)
      if (failed > 0) addToast('error', `${plural(failed, 'atendimento não foi', 'atendimentos não foram')}. Tente de novo daqui a pouco.`)
      else addToast('success', done > 0 ? `${plural(done, 'atendimento enviado', 'atendimentos enviados')} ao Google` : 'Nada para enviar')
    } catch (err) {
      addToast('error', errorMessage(err, RETRY))
    } finally {
      setBusy(null)
    }
  }

  const disconnect = async () => {
    setBusy('off')
    try {
      onChange(await disconnectGoogle())
      changed()
      addToast('success', 'Google Agenda desconectado')
    } catch (err) {
      addToast('error', errorMessage(err, RETRY))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <section className="card p-4 sm:p-5">
        <p className="eyebrow">Conectado</p>
        <p className="font-semibold text-[17px] mt-1 break-all">{state.email || 'Conta Google'}</p>
        <p className="text-[15px] text-muted mt-1">
          O que você marcar, remarcar ou cancelar aqui vai sozinho para o Google Agenda, de ontem até {SYNC_FUTURE_DAYS} dias à frente.
        </p>
      </section>

      <section className="card p-4 sm:p-5 space-y-4">
        <div>
          <label className="label" htmlFor="google-calendar">Em qual agenda</label>
          {calendarError ? (
            <ErrorState message={calendarError} onRetry={loadCalendars} />
          ) : calendars === null ? (
            <Loading label="Buscando as suas agendas…" className="py-4" />
          ) : (
            <select
              id="google-calendar"
              className="input"
              value={state.agenda}
              disabled={busy !== null}
              onChange={e => save(e.target.value, state.mostrar)}
            >
              {!calendars.some(c => c.id === state.agenda) && <option value={state.agenda}>{state.nomeAgenda || state.agenda}</option>}
              {calendars.map(c => <option key={c.id} value={c.id}>{c.principal ? `${c.nome} (principal)` : c.nome}</option>)}
            </select>
          )}
          <p className="hint">Para a agenda da clínica aparecer aqui, peça a quem criou para dar a você a permissão de fazer alterações nos eventos.</p>
        </div>
        <div>
          <p className="label" id="google-show">O que aparece no evento</p>
          <Segmented<ShowInEvent>
            label="O que aparece no evento"
            value={state.mostrar}
            onChange={v => save(state.agenda, v)}
            options={[{ value: 'nome', label: 'Cliente e serviço' }, { value: 'servico', label: 'Só o serviço' }]}
          />
          <p className="hint">
            {state.mostrar === 'nome'
              ? 'Quem vê a agenda vê o nome da cliente. Telefone, valores e anotações nunca vão.'
              : 'Ninguém vê o nome da cliente no Google. Telefone, valores e anotações nunca vão.'}
          </p>
        </div>
      </section>

      <div className="grid gap-2">
        <button type="button" className="btn-soft" disabled={busy !== null || !views} aria-busy={busy === 'sync'} onClick={syncNow}>
          <RefreshCw size={20} /> {busy === 'sync' ? 'Enviando…' : `Enviar os próximos ${SYNC_FUTURE_DAYS} dias agora`}
        </button>
        <button type="button" className="btn-ghost text-muted" disabled={busy !== null} onClick={disconnect}>
          {busy === 'off' ? 'Desconectando…' : 'Desconectar'}
        </button>
        <p className="text-[14px] text-muted px-1">Ao desconectar, os eventos que já foram continuam no Google.</p>
      </div>
    </div>
  )
}

/** Ajustes › Google Agenda: o que ela marca no Blush entra no Google Agenda (dela ou da clínica). */
export default function GoogleCalendarPanel() {
  const { addToast } = useToast()
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const [state, setState] = useState<GoogleState | null>(null)
  const [error, setError] = useState('')
  const [connecting, setConnecting] = useState(false)
  const handled = useRef(false)

  const load = useCallback(() => {
    setError('')
    loadGoogle().then(setState, err => setError(errorMessage(err, RETRY)))
  }, [])

  useEffect(() => {
    if (handled.current) return
    handled.current = true
    const result = params.get('google')
    const ligacao = params.get('ligacao')
    if (!result) return load()
    // Tira o resultado do endereço, para não confirmar de novo ao recarregar
    router.replace(`${pathname}?tab=google`, { scroll: false })
    if (result === 'confirmar' && ligacao) {
      confirmGoogle(ligacao).then(s => {
        setState({ ...s, disponivel: true })
        changed()
        addToast('success', 'Google Agenda conectado')
      }, err => { addToast('error', errorMessage(err, RETRY)); load() })
      return
    }
    addToast('error', RETURN_ERRORS[result] ?? RETURN_ERRORS.erro)
    load()
  }, [params, router, pathname, load, addToast])

  const connect = async () => {
    setConnecting(true)
    try {
      const { url } = await startGoogleConnect()
      window.location.assign(url)
    } catch (err) {
      addToast('error', errorMessage(err, RETRY))
      setConnecting(false)
    }
  }

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!state) return <Loading label="Buscando a conexão…" />
  if (!state.disponivel) {
    return <p className="text-[15px] text-muted px-1">A conexão com o Google Agenda chega em breve.</p>
  }
  if (state.conectado) return <Connected state={state} onChange={s => setState({ ...s, disponivel: true })} />

  return (
    <div className="space-y-4">
      <section className="card p-4 sm:p-5">
        <CalendarCheck size={28} className="text-brand" aria-hidden />
        <p className="font-semibold text-[17px] mt-2">Seus atendimentos no Google Agenda</p>
        <p className="text-[15px] text-muted mt-1">
          Marque aqui e o atendimento aparece no Google Agenda, no celular e no computador. Dá para usar a agenda
          compartilhada da clínica, para as colegas verem os horários. Remarcar e cancelar atualizam sozinhos.
        </p>
        <p className="text-[15px] text-muted mt-2">O Blush só cria eventos. Ele não lê a sua agenda do Google.</p>
      </section>
      <button type="button" className="btn-primary w-full" disabled={connecting} aria-busy={connecting} onClick={connect}>
        {connecting ? 'Abrindo o Google…' : 'Conectar Google Agenda'}
      </button>
    </div>
  )
}
