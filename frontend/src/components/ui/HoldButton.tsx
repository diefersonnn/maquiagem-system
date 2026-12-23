'use client'

/**
 * Botão de ação sem volta: segura para confirmar, no lugar do confirm() do navegador.
 * O fundo enche enquanto o dedo segura. Soltou antes, avisa como fazer.
 * Teclado e leitor de tela não seguram: lá, o primeiro toque avisa e o segundo confirma.
 */
import { useEffect, useRef, useState } from 'react'
import { useToast } from '@/app/providers'
import { cn } from '@/lib/utils'

export const HOLD_MS = 800
const ARMED_MS = 4000

export function HoldButton({
  onConfirm, children, hint, label, className, disabled, busy,
}: {
  onConfirm: () => void
  children: React.ReactNode
  /** Aviso ao soltar cedo, ex.: "Segure para excluir. A receita dele também sai do Caixa." */
  hint: string
  /** Nome lido pelo leitor de tela, quando o botão só tem um ícone */
  label?: string
  className?: string
  disabled?: boolean
  /** Mostra o botão em andamento (ver aria-busy em globals.css) */
  busy?: boolean
}) {
  const { addToast } = useToast()
  const [holding, setHolding] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const armedUntil = useRef(0)
  const fired = useRef(false)

  useEffect(() => () => clearTimeout(timer.current), [])

  const confirm = () => {
    fired.current = true
    setHolding(false)
    navigator.vibrate?.(15)
    onConfirm()
  }

  const start = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || disabled) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    fired.current = false
    setHolding(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(confirm, HOLD_MS)
  }

  // Soltou cedo: explica. Cancelado pelo navegador (ex.: a tela rolou): só para.
  const stop = (explain: boolean) => {
    if (!holding) return
    clearTimeout(timer.current)
    setHolding(false)
    if (explain && !fired.current) addToast('info', hint)
  }

  // detail 0: ativado pelo teclado ou por leitor de tela, sem dedo para segurar
  const onClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.detail !== 0 || disabled) return
    if (Date.now() < armedUntil.current) {
      armedUntil.current = 0
      onConfirm()
    } else {
      armedUntil.current = Date.now() + ARMED_MS
      addToast('info', `${hint} Ou ative o botão de novo para confirmar.`)
    }
  }

  return (
    <button
      type="button"
      className={cn('relative isolate overflow-hidden touch-manipulation [-webkit-touch-callout:none]', className)}
      aria-label={label}
      disabled={disabled}
      aria-busy={busy || undefined}
      onPointerDown={start}
      onPointerUp={() => stop(true)}
      onPointerCancel={() => stop(false)}
      onLostPointerCapture={() => stop(false)}
      onContextMenu={e => e.preventDefault()}
      onClick={onClick}
    >
      <span
        aria-hidden
        data-hold-fill
        className="absolute inset-0 -z-10 origin-left bg-current opacity-[.14] pointer-events-none"
        style={{
          transform: `scaleX(${holding ? 1 : 0})`,
          transition: `transform var(--hold-ms) ${holding ? 'linear' : 'ease-out'}`,
          ['--hold-ms' as string]: holding ? `${HOLD_MS}ms` : '160ms',
        }}
      />
      {children}
    </button>
  )
}
