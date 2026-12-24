'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, Download, MoreVertical, Share, SquarePlus } from 'lucide-react'
import { useToast } from '@/app/providers'
import { PLATFORM_NAME } from '@/lib/brand'
import { installGuide, type InstallGuide } from '@/lib/domain/install'
import { canPromptInstall, isInstalled, onInstallChange, promptInstall } from '@/lib/install'

function useGuide(): InstallGuide | null {
  const [guide, setGuide] = useState<InstallGuide | null>(null)
  useEffect(() => {
    const sync = () => setGuide(installGuide(navigator.userAgent, isInstalled(), canPromptInstall()))
    sync()
    return onInstallChange(sync)
  }, [])
  return guide
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="w-7 h-7 rounded-full bg-soft text-brand font-bold text-[15px] flex items-center justify-center shrink-0" aria-hidden>{n}</span>
      <span className="flex-1 pt-0.5">{children}</span>
    </li>
  )
}

/** Ajustes › Instalar no celular: o Blush na tela inicial, abrindo como app, sem a barra do navegador. */
export default function InstallPanel() {
  const guide = useGuide()
  const { addToast } = useToast()
  const [asking, setAsking] = useState(false)

  if (!guide) return null

  if (guide === 'installed') {
    return (
      <section className="card p-4 sm:p-5 flex items-start gap-3">
        <CheckCircle2 size={24} className="text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden />
        <p className="text-[15px]">O {PLATFORM_NAME} já está instalado neste aparelho. Abra pelo ícone na tela inicial.</p>
      </section>
    )
  }

  const install = async () => {
    setAsking(true)
    try {
      if (await promptInstall()) addToast('success', `${PLATFORM_NAME} instalado. O ícone está na tela inicial.`)
    } finally {
      setAsking(false)
    }
  }

  return (
    <div className="space-y-4">
      <section className="card p-4 sm:p-5">
        <p className="font-semibold text-[17px]">Use como app, direto da tela inicial</p>
        <p className="text-[15px] text-muted mt-1">
          Abre em tela cheia, mais rápido e até sem internet. O Google Agenda no iPhone também precisa do app instalado.
        </p>
      </section>

      {guide === 'prompt' && (
        <button type="button" className="btn-primary w-full" disabled={asking} aria-busy={asking} onClick={install}>
          <Download size={20} aria-hidden /> Instalar o {PLATFORM_NAME}
        </button>
      )}

      {guide === 'ios' && (
        <ol className="card p-4 sm:p-5 space-y-3 text-[15px]" aria-label="Como instalar no iPhone">
          <Step n={1}>Abra este endereço no <strong>Safari</strong>.</Step>
          <Step n={2}>Toque em <strong>Compartilhar</strong> <Share size={18} className="inline -mt-1" aria-label="(o quadrado com a seta para cima)" />, na barra de baixo ou de cima.</Step>
          <Step n={3}>Desça a lista e toque em <strong>Adicionar à Tela de Início</strong> <SquarePlus size={18} className="inline -mt-1" aria-hidden />.</Step>
          <Step n={4}>Toque em <strong>Adicionar</strong>. Pronto: o ícone do {PLATFORM_NAME} fica na tela inicial.</Step>
        </ol>
      )}

      {guide === 'android' && (
        <ol className="card p-4 sm:p-5 space-y-3 text-[15px]" aria-label="Como instalar no Android">
          <Step n={1}>Abra este endereço no <strong>Chrome</strong>.</Step>
          <Step n={2}>Toque no menu <MoreVertical size={18} className="inline -mt-1" aria-label="(os três pontinhos)" />, no canto de cima.</Step>
          <Step n={3}>Toque em <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong> e confirme.</Step>
        </ol>
      )}

      {guide === 'desktop' && (
        <ol className="card p-4 sm:p-5 space-y-3 text-[15px]" aria-label="Como instalar no computador">
          <Step n={1}>No Chrome ou no Edge, procure o ícone de instalar no fim da barra de endereço.</Step>
          <Step n={2}>Se não aparecer, abra o menu do navegador e escolha <strong>Instalar {PLATFORM_NAME}</strong> (às vezes em “Transmitir, salvar e compartilhar”).</Step>
        </ol>
      )}

      {guide === 'inapp' && (
        <section className="card p-4 sm:p-5 text-[15px]">
          <p>Você abriu o {PLATFORM_NAME} por dentro de outro app (Instagram, Facebook…), que não deixa instalar.</p>
          <p className="mt-2">Toque nos três pontinhos e escolha <strong>Abrir no navegador</strong>. Depois, volte aqui em Ajustes.</p>
        </section>
      )}
    </div>
  )
}
