'use client'

import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

// Folhas abertas, da de baixo para a de cima: só a de cima responde ao Esc
const stack: string[] = []

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), iframe, [tabindex]:not([tabindex="-1"])'

interface SheetProps {
  open: boolean
  onClose: () => void
  title?: React.ReactNode
  subtitle?: React.ReactNode
  children: React.ReactNode
  /** Botões fixos no rodapé, ao alcance do polegar */
  footer?: React.ReactNode
}

/** No celular sobe de baixo; no computador aparece no centro. */
export default function Sheet({ open, onClose, title, subtitle, children, footer }: SheetProps) {
  const id = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    stack.push(id)
    const previous = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    panelRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === id) onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      stack.splice(stack.indexOf(id), 1)
      if (stack.length === 0) document.body.style.overflow = ''
      previous?.focus?.({ preventScroll: true })
    }
  }, [open, id])

  // O Tab dá a volta dentro da folha de cima. O que está atrás não fica inert: os avisos moram lá e precisam ser lidos
  useEffect(() => {
    if (!open) return
    const onTab = (e: KeyboardEvent) => {
      const panel = panelRef.current
      if (e.key !== 'Tab' || !panel || stack[stack.length - 1] !== id) return
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => el.getClientRects().length > 0)
      const edge = e.shiftKey ? items[0] : items[items.length - 1]
      const at = document.activeElement
      const leaving = at === edge || !panel.contains(at) || (e.shiftKey && at === panel)
      if (!leaving) return
      e.preventDefault()
      const next = e.shiftKey ? items[items.length - 1] : items[0]
      next?.focus()
    }
    window.addEventListener('keydown', onTab)
    return () => window.removeEventListener('keydown', onTab)
  }, [open, id])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6">
      <div className="absolute inset-0 bg-black/45 animate-fade-in" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? `${id}-title` : undefined}
        tabIndex={-1}
        className="relative w-full sm:max-w-lg max-h-[92dvh] flex flex-col bg-card text-ink rounded-t-sheet sm:rounded-sheet shadow-sheet animate-sheet-up outline-none"
      >
        <div className="sm:hidden mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line shrink-0" aria-hidden />
        {title && (
          <div className="flex items-start gap-2 pl-5 pr-2 pt-2 sm:pt-4 pb-2 shrink-0">
            <div className="flex-1 min-w-0 pt-2">
              <h2 id={`${id}-title`} className="font-display text-[24px] leading-tight font-semibold">{title}</h2>
              {subtitle && <div className="text-[15px] text-muted mt-1">{subtitle}</div>}
            </div>
            <button type="button" onClick={onClose} className="icon-btn" aria-label="Fechar">
              <X size={22} />
            </button>
          </div>
        )}
        <div className={`flex-1 overflow-y-auto overscroll-contain px-5 ${footer ? 'pb-4' : 'pb-[calc(20px+env(safe-area-inset-bottom))]'}`}>
          {children}
        </div>
        {footer && (
          <div className="shrink-0 px-5 pt-3 pb-[calc(14px+env(safe-area-inset-bottom))] border-t border-line">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
