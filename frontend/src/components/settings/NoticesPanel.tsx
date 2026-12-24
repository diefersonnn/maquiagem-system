'use client'

import { useEffect, useState } from 'react'
import { BellRing, Share, SquarePlus } from 'lucide-react'
import { useToast } from '@/app/providers'
import { Loading } from '@/components/ui/bits'
import { NOTICES_CHANGED } from '@/components/layout/NoticeCounts'
import { errorMessage } from '@/lib/firestore'
import { currentSubscription, noticeSupport, turnOffNotices, turnOnNotices, type NoticeSupport } from '@/lib/notices'
import { useRefData } from '@/lib/refdata'

const RETRY = 'O servidor não respondeu. Tente de novo daqui a pouco.'

function What() {
  const ref = useRefData()
  return (
    <section className="card p-4 sm:p-5">
      <p className="eyebrow">O que chega</p>
      <ul className="mt-2 space-y-2 text-[15px]">
        <li><span className="font-semibold">Às 9h</span>, quando houver clientes de amanhã que ainda não confirmaram. Tocar abre a tela Hoje para mandar os lembretes.</li>
        {ref.settings.pageBooking && <li><span className="font-semibold">Na hora</span>, quando alguém pede um horário pela sua página.</li>}
      </ul>
      <p className="hint mt-3">Os avisos valem só para este aparelho. Para receber em outro, ligue nele também.</p>
    </section>
  )
}

/** Ajustes › Avisos no celular. Grátis: quem entrega é o próprio navegador do aparelho. */
export default function NoticesPanel() {
  const { addToast } = useToast()
  const [support, setSupport] = useState<NoticeSupport | null>(null)
  const [on, setOn] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const s = noticeSupport()
    setSupport(s)
    currentSubscription().then(sub => setOn(!!sub), () => setOn(false))
  }, [])

  if (support === null || (support === 'ok' && on === null)) return <Loading className="py-10" />

  const toggle = async () => {
    setBusy(true)
    try {
      if (on) {
        await turnOffNotices()
        setOn(false)
        addToast('success', 'Avisos desligados neste aparelho.')
      } else {
        await turnOnNotices()
        setOn(true)
        addToast('success', 'Avisos ligados. Um aviso de teste deve chegar em instantes.')
      }
      window.dispatchEvent(new Event(NOTICES_CHANGED))
    } catch (err) {
      addToast('error', errorMessage(err, RETRY))
      setSupport(noticeSupport())
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <What />
      {support === 'install' && (
        <section className="card p-4 sm:p-5 space-y-3">
          <p className="font-semibold">No iPhone, os avisos chegam só com o app na tela de início</p>
          <ol className="space-y-2 text-[15px] list-decimal pl-5">
            <li>No Safari, toque em <Share size={16} className="inline -mt-1" aria-label="Compartilhar" /> Compartilhar.</li>
            <li>Escolha <SquarePlus size={16} className="inline -mt-1" aria-hidden /> Adicionar à Tela de Início.</li>
            <li>Abra o app pelo ícone novo e volte aqui.</li>
          </ol>
          <p className="hint">Precisa do iOS 16.4 ou mais novo.</p>
        </section>
      )}
      {support === 'none' && (
        <p className="card p-4 sm:p-5 text-[15px]">Este navegador não recebe avisos. No celular, use o Chrome (Android) ou o app na tela de início (iPhone).</p>
      )}
      {support === 'blocked' && (
        <p className="card p-4 sm:p-5 text-[15px]">Os avisos estão bloqueados para este site. Libere nas configurações do navegador (Notificações) e volte aqui.</p>
      )}
      {support === 'ok' && (
        <div className="grid gap-2">
          <button type="button" className={on ? 'btn-ghost text-muted' : 'btn-primary'} disabled={busy} aria-busy={busy} onClick={toggle}>
            <BellRing size={20} /> {on ? 'Desligar os avisos neste aparelho' : 'Ligar os avisos neste aparelho'}
          </button>
          {on && <p className="text-[14px] text-muted px-1">Ligados neste aparelho.</p>}
        </div>
      )}
    </div>
  )
}
