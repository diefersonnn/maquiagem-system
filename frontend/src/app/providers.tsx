'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { reportError } from '@/lib/errorReport'
import { errorMessage, onLateWriteError } from '@/lib/firestore'
import { resolveTheme, SYSTEM_DARK, THEME_COLORS, THEME_KEY, toThemeChoice, type Theme, type ThemeChoice } from '@/lib/theme'

interface ThemeContextType {
  /** O que está na tela */
  theme: Theme
  /** O que a pessoa escolheu neste aparelho */
  choice: ThemeChoice
  chooseTheme: (choice: ThemeChoice) => void
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextType>({ theme: 'light', choice: 'system', chooseTheme: () => {}, toggleTheme: () => {} })

export function useTheme() {
  return useContext(ThemeContext)
}

type ToastType = 'success' | 'error' | 'info' | 'warning'

/** Um botão no aviso, como "Desfazer". Tocar fecha o aviso. */
export interface ToastAction {
  label: string
  onPress: () => void
}

interface Toast {
  id: number
  type: ToastType
  message: string
  action?: ToastAction
}

interface ToastContextType {
  addToast: (type: ToastType, message: string, action?: ToastAction) => void
}

const ToastContext = createContext<ToastContextType>({ addToast: () => {} })

export function useToast() {
  return useContext(ToastContext)
}

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme])
}

let nextToastId = 1

export function Providers({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>('light')
  const [choice, setChoice] = useState<ThemeChoice>('system')
  const [toasts, setToasts] = useState<Toast[]>([])

  const showTheme = useCallback((next: ThemeChoice) => {
    const shown = resolveTheme(next, window.matchMedia(SYSTEM_DARK).matches)
    setChoice(next)
    setTheme(shown)
    applyTheme(shown)
  }, [])

  // Ao abrir e quando o celular troca entre claro e escuro (sozinho à noite, por exemplo)
  useEffect(() => {
    const sync = () => showTheme(toThemeChoice(localStorage.getItem(THEME_KEY)))
    sync()
    const system = window.matchMedia(SYSTEM_DARK)
    system.addEventListener('change', sync)
    return () => system.removeEventListener('change', sync)
  }, [showTheme])

  const chooseTheme = useCallback((next: ThemeChoice) => {
    if (next === 'system') localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, next)
    showTheme(next)
  }, [showTheme])

  const toggleTheme = useCallback(() => chooseTheme(theme === 'light' ? 'dark' : 'light'), [chooseTheme, theme])

  const removeToast = useCallback((id: number) => setToasts(prev => prev.filter(t => t.id !== id)), [])

  const addToast = useCallback((type: ToastType, message: string, action?: ToastAction) => {
    const id = nextToastId++
    setToasts(prev => [...prev.slice(-2), { id, type, message, action }])
  }, [])

  // Gravação que terminou com erro depois de a tela já ter seguido (ex.: estava sem internet)
  useEffect(() => onLateWriteError(err => addToast('error', `Uma alteração não foi salva: ${errorMessage(err)}`)), [addToast])

  // App instalável: o service worker só roda no site publicado
  // Erros fora das telas (eventos, promessas): só o tipo e o lugar vão para o registro
  useEffect(() => {
    const onError = (e: ErrorEvent) => reportError(e.error ?? e)
    const onRejection = (e: PromiseRejectionEvent) => reportError(e.reason)
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onRejection)
    return () => {
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onRejection)
    }
  }, [])

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch(() => { /* sem service worker o app funciona igual, só sem modo offline */ })
  }, [])

  const themeValue = useMemo(() => ({ theme, choice, chooseTheme, toggleTheme }), [theme, choice, chooseTheme, toggleTheme])
  const toastValue = useMemo(() => ({ addToast }), [addToast])

  return (
    <ThemeContext.Provider value={themeValue}>
      <ToastContext.Provider value={toastValue}>
        {children}
        <div
          className="fixed inset-x-0 z-[70] flex flex-col items-center gap-2 px-4 pointer-events-none
            bottom-[calc(92px+env(safe-area-inset-bottom))] lg:bottom-6 lg:items-end lg:right-6 lg:left-auto"
          aria-live="polite"
          aria-relevant="additions"
        >
          {toasts.map(toast => <ToastItem key={toast.id} toast={toast} onClose={removeToast} />)}
        </div>
      </ToastContext.Provider>
    </ThemeContext.Provider>
  )
}

/** Tempo na tela. Com "Desfazer" fica mais, para dar tempo de ler e decidir. */
function toastDuration(toast: Toast) {
  return toast.action ? 12000 : toast.type === 'error' ? 8000 : 5000
}

/**
 * Um aviso. O tempo para enquanto o mouse está em cima ou o foco está dentro dele
 * (WCAG 2.2.1), e volta a contar do zero ao sair. Sem role próprio: a área de avisos
 * já é anunciada pelo leitor de tela, e um role a mais faria ele falar duas vezes.
 */
function ToastItem({ toast, onClose }: { toast: Toast; onClose: (id: number) => void }) {
  const [paused, setPaused] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (paused) return
    const timer = setTimeout(() => onClose(toast.id), toastDuration(toast))
    return () => clearTimeout(timer)
  }, [paused, toast, onClose])

  return (
    <div
      ref={box}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(box.current?.contains(document.activeElement) ?? false)}
      onFocus={() => setPaused(true)}
      onBlur={e => { if (!box.current?.contains(e.relatedTarget as Node | null)) setPaused(box.current?.matches(':hover') ?? false) }}
      className={`pointer-events-auto flex items-start gap-3 w-full max-w-sm px-4 py-3 rounded-2xl shadow-card text-[15px] font-medium animate-fade-in
        ${toast.type === 'success' ? 'bg-emerald-700 text-white' : ''}
        ${toast.type === 'error' ? 'bg-red-700 text-white' : ''}
        ${toast.type === 'warning' ? 'bg-amber-500 text-amber-950' : ''}
        ${toast.type === 'info' ? 'bg-ink text-bg' : ''}`}
    >
      {toast.type === 'success' && <CheckCircle2 size={20} className="shrink-0 mt-0.5" aria-hidden />}
      {toast.type === 'error' && <XCircle size={20} className="shrink-0 mt-0.5" aria-hidden />}
      {toast.type === 'warning' && <AlertTriangle size={20} className="shrink-0 mt-0.5" aria-hidden />}
      {toast.type === 'info' && <Info size={20} className="shrink-0 mt-0.5" aria-hidden />}
      <span className="flex-1">{toast.type === 'error' && <span className="sr-only">Erro: </span>}{toast.message}</span>
      {/* Área de toque de 44 px sem deixar o aviso mais alto */}
      {toast.action && (
        <button
          type="button"
          className="-my-2.5 min-h-11 px-2 shrink-0 font-bold underline underline-offset-4"
          onClick={() => { onClose(toast.id); toast.action?.onPress() }}
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => onClose(toast.id)}
        className="-my-2.5 -ml-3 -mr-3 w-11 h-11 shrink-0 inline-flex items-center justify-center opacity-80 hover:opacity-100"
        aria-label="Fechar aviso"
      >
        <X size={18} />
      </button>
    </div>
  )
}
