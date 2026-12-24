/** Conversa com o servidor das páginas sobre o Google Agenda (pagina/google.mjs). */
import { callServer, serverUrl } from './server'
import { currentTenant } from './paths'
import { applyResult, batches, freshConnect, planSync, type PendingConnect, type SentMap, type SyncSource } from './domain/googleSync'

const PAGES_URL = serverUrl(process.env.NEXT_PUBLIC_PAGES_URL)
const url = (path: string) => `${PAGES_URL}/api${path}`

/** Sem o servidor das páginas, a opção não aparece. */
export const hasGoogleServer = PAGES_URL !== ''

export type ShowInEvent = 'nome' | 'servico'

/** Minutos antes do atendimento em que o Google avisa. null: o padrão da agenda dela. */
export type Reminder = null | 15 | 30 | 60 | 120 | 1440
export const REMINDER_OPTIONS: { value: Reminder; label: string }[] = [
  { value: null, label: 'Como estiver na agenda do Google' },
  { value: 15, label: '15 minutos antes' },
  { value: 30, label: '30 minutos antes' },
  { value: 60, label: '1 hora antes' },
  { value: 120, label: '2 horas antes' },
  { value: 1440, label: '1 dia antes' },
]

export interface GoogleState {
  disponivel: boolean
  conectado: boolean
  email: string
  agenda: string
  nomeAgenda: string
  mostrar: ShowInEvent
  /** Servidor antigo não manda: vale como null */
  lembrete?: Reminder
}

export interface GoogleCalendarOption {
  id: string
  nome: string
  principal: boolean
}

export const loadGoogle = () => callServer<GoogleState>(url('/google'), 'GET')
export const startGoogleConnect = () => callServer<{ url: string; ligacao: string }>(url('/google/conectar'), 'POST', {})
/** Conectado, ou ainda esperando ela terminar no Google. */
export const confirmGoogle = (ligacao: string) =>
  callServer<GoogleState | { aguardando: true }>(url('/google/confirmar'), 'POST', { ligacao })

// A conexão começada neste aparelho. No iPhone, com o Blush na tela inicial, o Google abre numa
// janela por cima e o app pode até recarregar: a ligação fica guardada para confirmar na volta.
const connectKey = () => `blush-google-conectando:${currentTenant()}`

export function savedConnect(now = Date.now()): PendingConnect | null {
  try {
    return freshConnect(localStorage.getItem(connectKey()), now)
  } catch {
    return null
  }
}

export function saveConnect(pending: PendingConnect | null) {
  try {
    if (pending) localStorage.setItem(connectKey(), JSON.stringify(pending))
    else localStorage.removeItem(connectKey())
  } catch { /* sem espaço: confirma só enquanto a tela estiver aberta */ }
}
export const loadGoogleCalendars = () => callServer<{ agendas: GoogleCalendarOption[] }>(url('/google/agendas'), 'GET')
export const chooseGoogleCalendar = (agenda: string, nomeAgenda: string, mostrar: ShowInEvent, lembrete: Reminder) =>
  callServer<GoogleState>(url('/google'), 'PUT', { agenda, nomeAgenda, mostrar, lembrete })
export const disconnectGoogle = () => {
  forgetSent()
  return callServer<GoogleState>(url('/google'), 'DELETE')
}

// O que este aparelho já mandou, por espaço. Outro aparelho manda de novo, e o Google só atualiza.
const sentKey = () => `blush-google-enviados:${currentTenant()}`

function readSent(): SentMap {
  try {
    return JSON.parse(localStorage.getItem(sentKey()) ?? '{}') as SentMap
  } catch {
    return {}
  }
}

function writeSent(sent: SentMap) {
  try {
    localStorage.setItem(sentKey(), JSON.stringify(sent))
  } catch { /* sem espaço no aparelho: manda de novo da próxima vez */ }
}

/** Ao trocar de agenda ou do que aparece, tudo vai de novo. */
export function forgetSent() {
  try {
    localStorage.removeItem(sentKey())
  } catch { /* nada guardado */ }
}

/**
 * Manda ao Google o que mudou na agenda. Devolve quantos foram e quantos falharam.
 * Se um pedido falhar inteiro (sem internet), para e tenta na próxima mudança.
 */
export async function pushToGoogle(apts: SyncSource[], intervalMinutes: number, now = new Date()) {
  let sent = readSent()
  const plan = planSync(apts, sent, now, intervalMinutes)
  for (const id of plan.forget) delete sent[id]
  let done = 0, failed = 0
  for (const batch of batches(plan)) {
    const result = await callServer<{ enviados: number; apagados: number; falharam: string[] }>(url('/google/eventos'), 'POST', batch)
      .catch(err => { writeSent(sent); throw err })
    sent = applyResult(sent, batch, result.falharam)
    done += result.enviados + result.apagados
    failed += result.falharam.length
  }
  writeSent(sent)
  return { done, failed }
}
