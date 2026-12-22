'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useRefData } from '@/lib/refdata'
import { cleanTag, sameTag, tagCounts, TAG_MAX_LENGTH, TAGS_PER_CLIENT, toggleTag } from '@/lib/domain/tags'

const SUGGESTED_TAGS = ['Noiva', 'Madrinha', 'Pacote', 'Indicação']

/** Escolher etiquetas: as que já existem viram botões, e dá para criar uma nova. */
export default function TagField({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const ref = useRefData()
  const [draft, setDraft] = useState('')
  const used = tagCounts(ref.clients).map(t => t.tag)
  // Sugestões para começar, até a pessoa criar as dela
  const existing = [...used, ...SUGGESTED_TAGS.filter(t => !used.some(u => sameTag(u, t)))]
  const options = [...tags, ...existing.filter(t => !tags.some(x => sameTag(x, t)))]
  const full = tags.length >= TAGS_PER_CLIENT

  const add = () => {
    const tag = cleanTag(draft)
    if (!tag || full) return
    if (!tags.some(t => sameTag(t, tag))) onChange(toggleTag(tags, existing.find(t => sameTag(t, tag)) ?? tag))
    setDraft('')
  }

  return (
    <div>
      <label className="label" htmlFor="client-tag">Etiquetas</label>
      {options.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {options.map(t => {
            const on = tags.some(x => sameTag(x, t))
            return (
              <button key={t} type="button" className="chip" aria-pressed={on} disabled={!on && full} onClick={() => onChange(toggleTag(tags, t))}>
                {t}
              </button>
            )
          })}
        </div>
      )}
      <div className="flex gap-2">
        <input
          id="client-tag"
          className="input flex-1"
          value={draft}
          maxLength={TAG_MAX_LENGTH}
          enterKeyHint="done"
          placeholder="Nova etiqueta"
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }}
        />
        <button type="button" className="btn-soft px-4" onClick={add} disabled={!cleanTag(draft) || full}>
          <Plus size={18} /> Pôr
        </button>
      </div>
      <p className="hint">Ex.: noiva 2027, indicação, pacote. Não use para saúde nem nada que só a pessoa deveria saber.</p>
    </div>
  )
}
