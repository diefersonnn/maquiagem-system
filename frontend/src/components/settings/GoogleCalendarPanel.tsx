'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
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
  saveConnect, savedConnect, startGoogleConnect, REMINDER_OPTIONS, type GoogleCalendarOption, type GoogleState, type Reminder, type ShowInEvent,
} from '@/lib/googleCalendar'
import { CONNECT_MINUTES, SYNC_FUTURE_DAYS, SYNC_PAST_DAYS, type PendingConnect } from '@/lib/domain/googleSync'
import { plural } from '@/lib/domain/text'

const RETRY = 'O servidor não respondeu. Tente de novo daqui a pouco.'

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

  const reminder = state.lembrete ?? null
  const save = async (agenda: string, mostrar: ShowInEvent, lembrete: Reminder = reminder) => {
    const name = calendars?.find(c => c.id === agenda)?.nome ?? state.nomeAgenda
    setBusy('save')
    try {
      onChange(await chooseGoogleCalendar(agenda, name, mostrar, lembrete))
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
        <div>
          <label className="label" htmlFor="google-reminder">Me avisar antes do atendimento</label>
          <select
            id="google-reminder"
            className="select"
            value={reminder === null ? '' : String(reminder)}
            disabled={busy !== null}
            onChange={e => save(state.agenda, state.mostrar, (e.target.value === '' ? null : Number(e.target.value)) as Reminder)}
          >
            {REMINDER_OPTIONS.map(o => <option key={String(o.value)} value={o.value === null ? '' : String(o.value)}>{o.label}</option>)}
          </select>
          <p className="hint">O aviso chega como notificação do Google Agenda na conta conectada, no celular e no computador. Mudar aqui atualiza os atendimentos já enviados.</p>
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

/** Abre o Google por cima do app. Se o navegador não deixar, vai na mesma janela e volta pelo link. */
function openGoogle(url: string) {
  const opened = window.open(url, '_blank')
  if (opened) opened.opener = null
  else window.location.assign(url)
}

/** Enquanto ela autoriza no Google, o app pergunta ao servidor de tempos em tempos. */
const POLL_MS = 3000

/** Ajustes › Google Agenda: o que ela marca no Blush entra no Google Agenda (dela ou da clínica). */
export default function GoogleCalendarPanel() {
  const { addToast } = useToast()
  const [state, setState] = useState<GoogleState | null>(null)
  const [error, setError] = useState('')
  // Endereço do Google pedido antes do toque: abrir a janela precisa ser no próprio toque
  const [ready, setReady] = useState<PendingConnect | null>(null)
  const [waiting, setWaiting] = useState<PendingConnect | null>(null)
  const [preparing, setPreparing] = useState(false)
  const checking = useRef(false)

  const load = useCallback(() => {
    setError('')
    loadGoogle().then(setState, err => setError(errorMessage(err, RETRY)))
  }, [])

  // Voltou ao app (ou ele recarregou) no meio de uma conexão: continua esperando
  useEffect(() => {
    setWaiting(savedConnect())
    load()
  }, [load])

  const prepare = useCallback(async () => {
    setPreparing(true)
    try {
      const { url, ligacao } = await startGoogleConnect()
      const next = { url, ligacao, desde: Date.now() }
      setReady(next)
      return next
    } catch (err) {
      addToast('error', errorMessage(err, RETRY))
      return null
    } finally {
      setPreparing(false)
    }
  }, [addToast])

  const notConnected = state?.disponivel === true && !state.conectado
  useEffect(() => {
    if (notConnected && !waiting && !ready) void prepare()
  }, [notConnected, waiting, ready, prepare])

  const connect = () => {
    if (!ready || !savedFresh(ready)) {
      setReady(null)
      return
    }
    saveConnect(ready)
    setWaiting(ready)
    setReady(null)
    openGoogle(ready.url)
  }

  const stopWaiting = useCallback(() => {
    saveConnect(null)
    setWaiting(null)
  }, [])

  const check = useCallback(async () => {
    if (!waiting || checking.current) return
    if (!savedFresh(waiting)) {
      stopWaiting()
      addToast('error', 'A conexão demorou demais. Tente de novo.')
      return
    }
    checking.current = true
    try {
      const result = await confirmGoogle(waiting.ligacao)
      if ('aguardando' in result) return
      stopWaiting()
      setState({ ...result, disponivel: true })
      changed()
      addToast('success', 'Google Agenda conectado')
    } catch (err) {
      stopWaiting()
      addToast('error', errorMessage(err, RETRY))
    } finally {
      checking.current = false
    }
  }, [waiting, stopWaiting, addToast])

  useEffect(() => {
    if (!waiting) return
    const onVisible = () => { if (document.visibilityState === 'visible') void check() }
    const timer = window.setInterval(onVisible, POLL_MS)
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    onVisible()
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [waiting, check])

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!state) return <Loading label="Buscando a conexão…" />
  if (!state.disponivel) {
    return <p className="text-[15px] text-muted px-1">A conexão com o Google Agenda chega em breve.</p>
  }
  if (state.conectado) return <Connected state={state} onChange={s => setState({ ...s, disponivel: true })} />

  if (waiting) {
    return (
      <div className="space-y-4">
        <section className="card p-4 sm:p-5" aria-live="polite">
          <Loading label="Esperando o Google…" className="py-2" />
          <p className="text-[15px] text-muted mt-2">
            Escolha a conta e permita o acesso à agenda na janela do Google. Depois, feche a janela e volte para cá:
            o Blush termina a conexão sozinho.
          </p>
        </section>
        <div className="grid gap-2">
          <button type="button" className="btn-soft" onClick={() => openGoogle(waiting.url)}>Abrir o Google de novo</button>
          <button type="button" className="btn-ghost" onClick={stopWaiting}>Cancelar</button>
        </div>
      </div>
    )
  }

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
      <button type="button" className="btn-primary w-full" disabled={!ready || preparing} aria-busy={preparing} onClick={connect}>
        {ready ? 'Conectar Google Agenda' : 'Preparando…'}
      </button>
    </div>
  )
}

/** O servidor guarda a autorização por pouco tempo: um endereço velho precisa ser pedido de novo. */
const savedFresh = (pending: PendingConnect) => Date.now() - pending.desde < (CONNECT_MINUTES - 1) * 60_000
