'use client'

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

// Folhas abertas, da de baixo para a de cima: só a de cima responde ao Esc
const stack: string[] = []

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), iframe, [tabindex]:not([tabindex="-1"])'

interface SheetProps {
  open: boolean
  /** Fecha sem perguntar: é o que salvar usa */
  onClose: () => void
  /** Há algo digitado: tocar fora, no X, no Esc ou no Voltar pergunta antes de fechar */
  dirty?: boolean
  title?: React.ReactNode
  subtitle?: React.ReactNode
  children: React.ReactNode
  /** Botões fixos no rodapé, ao alcance do polegar */
  footer?: React.ReactNode
}

/** Existe no Chrome do Android (126 em diante): entrega o Voltar do celular para a folha. O Safari não tem. */
interface BackWatcher extends EventTarget { destroy: () => void }

const UnsavedContext = createContext<(id: string, unsaved: boolean) => void>(() => {})

/** Para um formulário dentro de uma folha, como o cadastro rápido no agendamento: avisa que há algo digitado nele. */
export function useUnsaved(unsaved: boolean) {
  const id = useId()
  const report = useContext(UnsavedContext)
  useEffect(() => {
    report(id, unsaved)
    return () => report(id, false)
  }, [report, id, unsaved])
}

/** true se os valores estão diferentes de quando o formulário abriu: o que já veio preenchido não conta. */
export function useChanged(values: unknown): boolean {
  const now = JSON.stringify(values)
  const [first] = useState(now)
  return now !== first
}

/** No celular sobe de baixo; no computador aparece no centro. */
export default function Sheet({ open, onClose, dirty = false, title, subtitle, children, footer }: SheetProps) {
  const id = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty

  const inner = useRef(new Set<string>())
  const report = useCallback((key: string, unsaved: boolean) => {
    if (unsaved) inner.current.add(key)
    else inner.current.delete(key)
  }, [])

  // "Descartar o que você digitou?" no lugar dos botões do rodapé
  const [asking, setAsking] = useState(false)
  const stayRef = useRef<HTMLButtonElement>(null)
  const cameFrom = useRef<HTMLElement | null>(null)
  const hasUnsaved = useCallback(() => dirtyRef.current || inner.current.size > 0, [])
  const requestClose = () => {
    if (hasUnsaved()) setAsking(true)
    else onClose()
  }
  const requestCloseRef = useRef(requestClose)
  requestCloseRef.current = requestClose

  useEffect(() => {
    if (!asking) return
    cameFrom.current = document.activeElement as HTMLElement | null
    stayRef.current?.focus()
  }, [asking])

  const stay = () => {
    setAsking(false)
    const field = cameFrom.current
    if (field && bodyRef.current?.contains(field)) field.focus()
    else panelRef.current?.focus({ preventScroll: true })
  }

  // O Voltar do Android fecha a folha antes de trocar de tela. O navegador só deixa segurar uma vez:
  // um segundo Voltar seguido, sem nenhum toque no meio, fecha mesmo
  useEffect(() => {
    const Watcher = (window as unknown as { CloseWatcher?: new () => BackWatcher }).CloseWatcher
    if (!open || !Watcher) return
    const watcher = new Watcher()
    watcher.addEventListener('cancel', e => {
      if (!hasUnsaved()) return
      e.preventDefault()
      setAsking(true)
    })
    watcher.addEventListener('close', () => onCloseRef.current())
    return () => watcher.destroy()
  }, [open, hasUnsaved])

  useEffect(() => {
    if (!open) return
    stack.push(id)
    const previous = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    panelRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || stack[stack.length - 1] !== id) return
      // Sem isto, o Chrome entregaria o mesmo Esc também ao CloseWatcher
      e.preventDefault()
      requestCloseRef.current()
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
      <div className="absolute inset-0 bg-black/45 animate-fade-in" onClick={requestClose} aria-hidden />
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
            <button type="button" onClick={requestClose} className="icon-btn" aria-label="Fechar">
              <X size={22} />
            </button>
          </div>
        )}
        {/* Voltar a mexer nos campos também é continuar: a pergunta sai da frente do Salvar */}
        <div
          ref={bodyRef}
          className={`flex-1 overflow-y-auto overscroll-contain px-5 ${footer ? 'pb-4' : 'pb-[calc(20px+env(safe-area-inset-bottom))]'}`}
          onFocus={() => setAsking(false)}
          onPointerDown={() => setAsking(false)}
        >
          <UnsavedContext.Provider value={report}>{children}</UnsavedContext.Provider>
        </div>
        {asking ? (
          <div role="group" aria-labelledby={`${id}-ask`} className="shrink-0 px-5 pt-3 pb-[calc(14px+env(safe-area-inset-bottom))] border-t border-line space-y-3">
            <p id={`${id}-ask`} className="font-semibold">Descartar o que você digitou?</p>
            <div className="flex gap-2">
              <button type="button" className="btn-outline text-red-700 dark:text-red-300" onClick={onClose}>Descartar</button>
              <button type="button" ref={stayRef} className="btn-primary flex-1" onClick={stay}>Continuar aqui</button>
            </div>
          </div>
        ) : footer && (
          <div className="shrink-0 px-5 pt-3 pb-[calc(14px+env(safe-area-inset-bottom))] border-t border-line">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
