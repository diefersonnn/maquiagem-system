'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, ChevronRight, Circle } from 'lucide-react'
import { useRefData } from '@/lib/refdata'
import { isInstalled, onInstallChange } from '@/lib/install'
import { deviceKey } from '@/lib/paths'
import { firstSteps, showFirstSteps } from '@/lib/domain/firstSteps'

const HIDDEN_KEY = 'firstStepsHidden'

function readHidden() {
  try {
    return localStorage.getItem(deviceKey(HIDDEN_KEY)) === '1'
  } catch {
    return false
  }
}

/**
 * Tela Hoje: "Primeiros passos" com o que mostra valor no teste (serviços, horário, clientes e
 * o app instalado), marcados pelos próprios dados. Some quando tudo está feito ou com "Esconder".
 */
export default function StarterNotice() {
  const ref = useRefData()
  // undefined até ler o aparelho, para o cartão não piscar
  const [hidden, setHidden] = useState<boolean | undefined>(undefined)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    setHidden(readHidden())
    const sync = () => setInstalled(isInstalled())
    sync()
    return onInstallChange(sync)
  }, [])

  if (!ref.ready || ref.support || hidden !== false) return null
  const state = {
    services: ref.activeServices.length,
    clients: ref.clients.length,
    hasWorkingHours: ref.settings.hasWorkingHours,
    installed,
  }
  if (!showFirstSteps(state)) return null
  const steps = firstSteps(state)
  const done = steps.filter(s => s.complete).length

  const hide = () => {
    try { localStorage.setItem(deviceKey(HIDDEN_KEY), '1') } catch { /* some só agora */ }
    setHidden(true)
  }

  return (
    <section className="card mt-4 p-4 sm:p-5" aria-labelledby="primeiros-passos">
      <div className="flex items-baseline gap-2">
        <h2 id="primeiros-passos" className="flex-1 font-semibold text-[17px]">Primeiros passos</h2>
        <span className="text-[14px] text-muted num">{done} de {steps.length}</span>
      </div>
      <div
        className="mt-2 h-1.5 rounded-full bg-soft overflow-hidden" role="progressbar"
        aria-label="Primeiros passos feitos" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}
      >
        <div className="h-full bg-brand rounded-full transition-[width]" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <ul className="mt-2 -mx-2">
        {steps.map(step => (
          <li key={step.id}>
            {step.complete ? (
              <p className="flex items-center gap-3 min-h-12 px-2 text-muted">
                <CheckCircle2 size={22} className="shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden />
                <span className="flex-1 line-through decoration-1">{step.done}</span>
                <span className="sr-only">(feito)</span>
              </p>
            ) : (
              <Link href={step.href} className="flex items-center gap-3 min-h-14 px-2 py-1.5 rounded-2xl hover:bg-ink/[.03] active:bg-ink/[.06]">
                <Circle size={22} className="shrink-0 text-brand" aria-hidden />
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold">{step.todo}</span>
                  <span className="block text-[14px] text-muted">{step.hint}</span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
              </Link>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="btn-ghost text-muted -ml-3 mt-1 min-h-11 px-3 text-[15px]" onClick={hide}>Esconder</button>
    </section>
  )
}
