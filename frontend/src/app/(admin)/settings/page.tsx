'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  BellRing, CalendarCheck, ArrowLeft, BadgeCheck, FileUp, ChevronRight, Clock, CreditCard, DatabaseBackup, Globe, LifeBuoy, LogOut, MessageCircle, Moon, Plus, QrCode, Smartphone, Sparkles, UserRound,
  type LucideIcon,
} from 'lucide-react'
import type { PaymentMethod, Service } from '@/types'
import PageHeader from '@/components/layout/PageHeader'
import { Loading } from '@/components/ui/bits'
import BackupPanel from '@/components/settings/BackupPanel'
import ImportPanel from '@/components/settings/ImportPanel'
import PixPanel from '@/components/settings/PixPanel'
import { PaymentMethodSheet, ServiceSheet } from '@/components/settings/CatalogSheets'
import ProfileForm from '@/components/settings/ProfileForm'
import PublicPagePanel from '@/components/settings/PublicPagePanel'
import GoogleCalendarPanel from '@/components/settings/GoogleCalendarPanel'
import InstallPanel from '@/components/settings/InstallPanel'
import NoticesPanel from '@/components/settings/NoticesPanel'
import SubscriptionPanel from '@/components/settings/SubscriptionPanel'
import SupportLogPanel from '@/components/settings/SupportLogPanel'
import TemplateEditor from '@/components/settings/TemplateEditor'
import TenantForm from '@/components/settings/TenantForm'
import WorkingHoursEditor from '@/components/settings/WorkingHoursEditor'
import { useTheme } from '@/app/providers'
import { useAuth } from '@/hooks/useAuth'
import { hasBilling } from '@/lib/billing'
import { hasPages } from '@/lib/pages'
import { hasGoogleServer } from '@/lib/googleCalendar'
import { useRefData } from '@/lib/refdata'
import { hasSite, PRIVACY_URL, TERMS_URL } from '@/lib/site'
import { saveSetting } from '@/lib/firestore'
import type { ThemeChoice } from '@/lib/theme'
import { useWrite } from '@/lib/useWrite'
import { cn, formatCurrency } from '@/lib/utils'
import { formatDuration } from '@/lib/domain/slots'
import { pendingSuggestions } from '@/lib/domain/services'
import { SETTING_KEYS, TEMPLATE_FIELDS } from '@/lib/domain/messages'

type SectionId = 'pix' | 'importar' | 'servicos' | 'pagamentos' | 'agenda' | 'mensagens' | 'pagina' | 'google' | 'avisos' | 'perfil' | 'assinatura' | 'suporte' | 'backup' | 'aparencia' | 'instalar'

/** O id fica no endereço (?tab=) e não muda com o nome. As descrições cabem numa linha em 360 px. */
const GROUPS: { title: string; sections: { id: SectionId; label: string; hint: string; icon: LucideIcon }[] }[] = [
  {
    title: 'Atendimento',
    sections: [
      { id: 'servicos', label: 'Serviços', hint: 'Nomes, preços e duração', icon: Sparkles },
      { id: 'agenda', label: 'Horário de trabalho', hint: 'Expediente e intervalo', icon: Clock },
      { id: 'pagamentos', label: 'Formas de pagamento', hint: 'Pix, cartão, dinheiro…', icon: CreditCard },
      { id: 'pix', label: 'Pix para o sinal', hint: 'Sua chave para pedir sinal', icon: QrCode },
      { id: 'google', label: 'Google Agenda', hint: 'Seus horários no Google', icon: CalendarCheck },
      { id: 'avisos', label: 'Avisos no celular', hint: 'Lembretes e pedidos novos', icon: BellRing },
    ],
  },
  {
    title: 'Clientes',
    sections: [
      { id: 'mensagens', label: 'Mensagens prontas', hint: 'Lembrete e aniversário', icon: MessageCircle },
      { id: 'pagina', label: 'Minha página', hint: 'Link com os seus serviços', icon: Globe },
      { id: 'importar', label: 'Importar contatos', hint: 'Do celular ou de planilha', icon: FileUp },
    ],
  },
  {
    title: 'Conta e dados',
    sections: [
      { id: 'perfil', label: 'Perfil e senha', hint: 'Seu nome e o do espaço', icon: UserRound },
      { id: 'assinatura', label: 'Assinatura', hint: 'Plano e pagamento', icon: BadgeCheck },
      { id: 'aparencia', label: 'Aparência', hint: 'Claro ou escuro', icon: Moon },
      { id: 'instalar', label: 'Instalar no celular', hint: 'Abrir como app, da tela inicial', icon: Smartphone },
      { id: 'backup', label: 'Backup', hint: 'Baixar todos os dados', icon: DatabaseBackup },
      { id: 'suporte', label: 'Acessos do suporte', hint: 'Quando o suporte entrou', icon: LifeBuoy },
    ],
  },
]

const INTERVAL_PRESETS = [0, 30, 45, 60, 90]

function ListRow({ title, subtitle, right, onClick, muted }: { title: string; subtitle?: string; right?: React.ReactNode; onClick: () => void; muted?: boolean }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-3 w-full min-h-[60px] px-4 py-2.5 text-left hover:bg-ink/[.03] active:bg-ink/[.06]">
      <span className="flex-1 min-w-0">
        <span className={cn('font-semibold line-clamp-2 break-words', muted && 'text-muted')}>{title}</span>
        {subtitle && <span className="block text-[14px] text-muted truncate">{subtitle}</span>}
      </span>
      {right}
      <ChevronRight size={18} className="text-muted shrink-0" />
    </button>
  )
}

function ServicesSection() {
  const ref = useRefData()
  const [editing, setEditing] = useState<Service | 'new' | { name: string; duration: number } | null>(null)
  const list = [...ref.activeServices, ...ref.services.filter(s => !s.active)]
  const suggestions = pendingSuggestions(ref.texts.serviceSuggestions, ref.services)
  return (
    <>
      <button type="button" className="btn-soft w-full mb-4" onClick={() => setEditing('new')}><Plus size={20} /> Novo serviço</button>
      {suggestions.length > 0 && (
        <section className="card p-4 sm:p-5 mb-4" aria-labelledby="service-suggestions">
          <h2 id="service-suggestions" className="font-semibold">Comece pelos mais comuns</h2>
          <p className="text-[15px] text-muted mt-0.5">Toque, confira o nome e ponha o seu preço.</p>
          <ul className="flex flex-wrap gap-2 mt-3">
            {suggestions.map(s => (
              <li key={s.name}>
                <button type="button" className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-full border border-line bg-card text-[15px] font-semibold hover:bg-soft" onClick={() => setEditing(s)}>
                  <Plus size={16} className="text-brand" aria-hidden /> {s.name}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {list.length === 0 ? (
        <p className="card p-5 text-muted">Nenhum serviço ainda.</p>
      ) : (
        <div className="card overflow-hidden divide-y divide-line">
          {list.map(s => (
            <ListRow
              key={s.id}
              title={s.name}
              subtitle={s.active ? (s.duration ? formatDuration(s.duration) : undefined) : 'Desativado'}
              muted={!s.active}
              right={<span className="font-semibold num">{formatCurrency(s.price)}</span>}
              onClick={() => setEditing(s)}
            />
          ))}
        </div>
      )}
      {editing && (
        <ServiceSheet
          service={editing !== 'new' && 'id' in editing ? editing : undefined}
          initial={editing !== 'new' && !('id' in editing) ? editing : undefined}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function PaymentsSection() {
  const ref = useRefData()
  const [editing, setEditing] = useState<PaymentMethod | 'new' | null>(null)
  const list = [...ref.activePaymentMethods, ...ref.paymentMethods.filter(p => !p.active)]
  return (
    <>
      <button type="button" className="btn-soft w-full mb-4" onClick={() => setEditing('new')}><Plus size={20} /> Nova forma de pagamento</button>
      {list.length === 0 ? (
        <p className="card p-5 text-muted">Nenhuma forma de pagamento ainda.</p>
      ) : (
        <div className="card overflow-hidden divide-y divide-line">
          {list.map(p => (
            <ListRow key={p.id} title={p.name} subtitle={p.active ? undefined : 'Desativada'} muted={!p.active} onClick={() => setEditing(p)} />
          ))}
        </div>
      )}
      {editing && <PaymentMethodSheet method={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function AgendaSection() {
  const ref = useRefData()
  const { busy, run } = useWrite()
  const saved = ref.settings.intervalMinutes
  const [value, setValue] = useState(String(saved))
  useEffect(() => setValue(String(saved)), [saved])
  const minutes = Number.parseInt(value, 10)
  const valid = Number.isFinite(minutes) && minutes >= 0 && minutes <= 480

  return (
    <section className="card p-4 sm:p-5 space-y-4">
      <div>
        <h2 className="font-semibold text-[17px]">Intervalo mínimo entre atendimentos</h2>
        <p className="text-[15px] text-muted">
          Se dois atendimentos ficarem mais perto que isso, o app avisa antes de agendar e não sugere o horário.
          “Livre” desliga o aviso.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {INTERVAL_PRESETS.map(v => (
          <button key={v} type="button" className="chip" aria-pressed={minutes === v} onClick={() => setValue(String(v))}>
            {v === 0 ? 'Livre' : `${v} min`}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="interval" className="text-[15px] text-muted">Outro:</label>
        <input id="interval" type="number" inputMode="numeric" min={0} max={480} step={5} className="input w-28 num text-center" value={value} onChange={e => setValue(e.target.value)} />
        <span className="text-[15px] text-muted">minutos</span>
      </div>
      {!valid && <p className="text-[14px] text-red-600 dark:text-red-400">Use de 0 a 480 minutos.</p>}
      <button
        aria-busy={!!busy}
        type="button"
        className="btn-primary w-full"
        disabled={!valid || minutes === saved || !!busy}
        onClick={() => run('save', () => saveSetting(SETTING_KEYS.interval, String(minutes)), 'Intervalo salvo')}
      >
        {busy ? 'Salvando…' : 'Salvar intervalo'}
      </button>
      <p className="text-[14px] text-muted">Em uso agora: {saved === 0 ? 'livre (sem aviso)' : `${saved} minutos`}.</p>
    </section>
  )
}

function MessagesSection() {
  const ref = useRefData()
  const nameOnly = TEMPLATE_FIELDS.filter(f => f.key === '{nome}')
  return (
    <div className="space-y-4">
      <p className="text-[15px] text-muted">
        O botão do WhatsApp abre a conversa com a mensagem já escrita. No Instagram e no Facebook, a mensagem é copiada para você colar.
      </p>
      <TemplateEditor
        title="Lembrete do atendimento"
        description="Usada em “Lembrar no WhatsApp” e no próximo atendimento da tela Hoje."
        settingKey={SETTING_KEYS.reminder}
        value={ref.settings.reminderTemplate}
        fallback={ref.texts.templates.reminder}
      />
      <TemplateEditor
        title="Chamar de volta"
        description="Para clientes sem visita há 60 dias ou mais."
        settingKey={SETTING_KEYS.winBack}
        value={ref.settings.winBackTemplate}
        fallback={ref.texts.templates.winBack}
        fields={nameOnly}
      />
      <TemplateEditor
        title="Aniversário"
        description="Para quem faz aniversário no dia ou no mês."
        settingKey={SETTING_KEYS.birthday}
        value={ref.settings.birthdayTemplate}
        fallback={ref.texts.templates.birthday}
        fields={nameOnly}
      />
    </div>
  )
}

const THEME_CHOICES: { value: ThemeChoice; label: string; hint?: string }[] = [
  { value: 'system', label: 'Igual ao celular', hint: 'Segue o tema do aparelho' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro', hint: 'Mais confortável à noite' },
]

function AppearanceSection() {
  const { choice, chooseTheme } = useTheme()
  return (
    <>
      <fieldset className="card overflow-hidden divide-y divide-line">
        <legend className="sr-only">Aparência</legend>
        {THEME_CHOICES.map(o => (
          <label key={o.value} className="flex items-center gap-3 min-h-[60px] px-4 py-2.5 cursor-pointer hover:bg-ink/[.03] active:bg-ink/[.06]">
            <span className="flex-1 min-w-0">
              <span className="block font-semibold">{o.label}</span>
              {o.hint && <span className="block text-[14px] text-muted">{o.hint}</span>}
            </span>
            <input type="radio" name="tema" className="w-6 h-6 shrink-0 accent-brand" checked={choice === o.value} onChange={() => chooseTheme(o.value)} />
          </label>
        ))}
      </fieldset>
      <p className="text-[14px] text-muted px-1 mt-2">Fica salvo neste aparelho.</p>
    </>
  )
}

/** No modo suporte, só o espaço: o nome e a senha seriam os da conta de suporte, e não os da profissional. */
function ProfileSection() {
  const { support } = useRefData()
  return (
    <div className="space-y-4">
      <TenantForm />
      {support
        ? <p className="text-[15px] text-muted px-1">O nome e a senha da profissional só ela muda, na conta dela.</p>
        : <ProfileForm />}
    </div>
  )
}

function SectionContent({ id }: { id: SectionId }) {
  switch (id) {
    case 'servicos': return <ServicesSection />
    case 'pagamentos': return <PaymentsSection />
    case 'importar': return <ImportPanel />
    case 'pix': return <PixPanel />
    case 'agenda': return <div className="space-y-4"><WorkingHoursEditor /><AgendaSection /></div>
    case 'mensagens': return <MessagesSection />
    case 'pagina': return <PublicPagePanel />
    case 'google': return <GoogleCalendarPanel />
    case 'avisos': return <NoticesPanel />
    case 'perfil': return <ProfileSection />
    case 'assinatura': return <SubscriptionPanel />
    case 'suporte': return <SupportLogPanel />
    case 'backup': return <BackupPanel />
    case 'aparencia': return <AppearanceSection />
    case 'instalar': return <InstallPanel />
  }
}

function Settings() {
  const params = useSearchParams()
  const { logout } = useAuth()
  const [leaving, setLeaving] = useState(false)
  // Só para quem paga: conta sem vencimento e suporte não têm assinatura
  const { subscription, support } = useRefData()
  const pays = subscription.paidUntil !== null && hasBilling
  const visible = (id: SectionId) => {
    if (id === 'assinatura') return pays
    if (id === 'pagina') return hasPages
    // Só a dona da conta conecta a agenda dela
    if (id === 'google') return hasGoogleServer && !support
    // Os avisos vão para o aparelho da dona da conta
    if (id === 'avisos') return hasPages && !support
    return true
  }
  const groups = GROUPS
    .map(g => ({ ...g, sections: g.sections.filter(s => visible(s.id)) }))
    .filter(g => g.sections.length > 0)
  const raw = params.get('tab')
  const section = groups.flatMap(g => g.sections).find(s => s.id === raw)

  if (section) {
    return (
      <>
        <PageHeader
          before={
            <Link href="/settings" className="icon-btn -ml-3 mt-1" aria-label="Voltar para Ajustes">
              <ArrowLeft size={22} />
            </Link>
          }
          eyebrow="Ajustes"
          title={section.label}
        />
        <SectionContent id={section.id} />
      </>
    )
  }

  return (
    <>
      <PageHeader title="Ajustes" />
      <nav className="space-y-5" aria-label="Seções de Ajustes">
        {groups.map(g => (
          <div key={g.title}>
            <h2 className="eyebrow px-1 mb-1.5">{g.title}</h2>
            <div className="card overflow-hidden divide-y divide-line">
              {g.sections.map(s => (
                <Link key={s.id} href={`/settings?tab=${s.id}`} className="flex items-center gap-3 min-h-[64px] px-4 py-2.5 hover:bg-ink/[.03] active:bg-ink/[.06]">
                  <span className="w-10 h-10 rounded-2xl bg-soft text-brand flex items-center justify-center shrink-0">
                    <s.icon size={20} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold">{s.label}</span>
                    <span className="block text-[14px] text-muted">{s.hint}</span>
                  </span>
                  <ChevronRight size={18} className="text-muted shrink-0" />
                </Link>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <button
        aria-busy={leaving}
        type="button"
        className="btn-danger w-full mt-6"
        disabled={leaving}
        onClick={async () => { setLeaving(true); await logout() }}
      >
        <LogOut size={20} /> {leaving ? 'Saindo…' : 'Sair da conta'}
      </button>
      {hasSite && (
        <p className="flex justify-center gap-6 mt-3 text-[15px] text-muted">
          <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-12 underline">Termos de uso</a>
          <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-12 underline">Privacidade</a>
        </p>
      )}
    </>
  )
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Settings />
    </Suspense>
  )
}
