'use client'

import { useEffect, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { saveSetting } from '@/lib/firestore'
import { useRefData } from '@/lib/refdata'
import { useWrite } from '@/lib/useWrite'
import { TEMPLATE_FIELDS, fillTemplate } from '@/lib/domain/messages'

const SAMPLE = { nome: 'Maria', quando: 'amanhã', hora: '14:00', data: '19/12' }

/** Edita uma mensagem pronta, com os campos que viram dados do atendimento e uma prévia. */
export default function TemplateEditor({
  title, description, settingKey, value, fallback, fields = TEMPLATE_FIELDS,
}: {
  title: string
  description: string
  settingKey: string
  /** Texto em uso (o padrão, se nunca foi mudado) */
  value: string
  fallback: string
  fields?: { key: string; label: string }[]
}) {
  const { texts } = useRefData()
  const { busy, run } = useWrite()
  const [text, setText] = useState(value)
  const [dirty, setDirty] = useState(false)
  const areaRef = useRef<HTMLTextAreaElement>(null)

  // Atualiza se mudar em outro aparelho, enquanto não houver edição aqui
  useEffect(() => {
    if (!dirty) setText(value)
  }, [value, dirty])

  const insert = (field: string) => {
    const el = areaRef.current
    const start = el?.selectionStart ?? text.length
    const end = el?.selectionEnd ?? text.length
    const next = `${text.slice(0, start)}${field}${text.slice(end)}`
    setText(next)
    setDirty(true)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + field.length, start + field.length)
    })
  }

  const save = async () => {
    const clean = text.trim()
    // Igual ao padrão: grava vazio, e o app segue usando o padrão (inclusive se ele melhorar)
    const ok = await run('save', () => saveSetting(settingKey, clean === fallback ? '' : clean), 'Mensagem salva')
    if (ok) setDirty(false)
  }

  return (
    <section className="card p-4 sm:p-5 space-y-3">
      <div>
        <h2 className="font-semibold text-[17px]">{title}</h2>
        <p className="text-[15px] text-muted">{description}</p>
      </div>
      <textarea
        ref={areaRef}
        className="input py-3 min-h-[120px]"
        value={text}
        onChange={e => { setText(e.target.value); setDirty(true) }}
        aria-label={title}
      />
      <div>
        <p className="text-[13px] text-muted mb-1.5">Toque para inserir:</p>
        <div className="flex flex-wrap gap-2">
          {fields.map(f => (
            <button key={f.key} type="button" className="chip px-3" onClick={() => insert(f.key)} title={f.label}>
              {f.key}
            </button>
          ))}
        </div>
        <ul className="mt-2 text-[13px] text-muted space-y-0.5">
          {fields.map(f => <li key={f.key}><span className="font-semibold">{f.key}</span>: {f.label}</li>)}
        </ul>
      </div>
      <div className="rounded-2xl bg-soft/60 p-3">
        <p className="text-[13px] text-muted mb-1">Prévia</p>
        <p className="text-[15px] whitespace-pre-line">{fillTemplate(text.trim() || fallback, { ...SAMPLE, servico: texts.examples.service })}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-ghost px-3"
          onClick={() => { setText(fallback); setDirty(true) }}
          disabled={text.trim() === fallback}
        >
          <RotateCcw size={18} /> Padrão
        </button>
        <button type="button" aria-busy={!!busy} className="btn-primary flex-1" onClick={save} disabled={!dirty || !!busy}>
          {busy ? 'Salvando…' : 'Salvar mensagem'}
        </button>
      </div>
    </section>
  )
}
