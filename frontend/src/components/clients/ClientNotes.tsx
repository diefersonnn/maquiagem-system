'use client'

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { Client } from '@/types'
import { SectionTitle } from '@/components/ui/bits'
import { addClientNote, deleteClientNote } from '@/lib/firestore'
import { useWrite } from '@/lib/useWrite'
import { formatDate } from '@/lib/utils'
import { cleanNoteText, NOTE_MAX_LENGTH } from '@/lib/domain/notes'

/** Anotações com data no perfil: o que aconteceu em cada conversa ou visita, da mais nova para a mais antiga. */
export default function ClientNotes({ client }: { client: Client }) {
  const { busy, run } = useWrite()
  const [text, setText] = useState('')
  const [showAll, setShowAll] = useState(false)
  const log = client.log ?? []
  const visible = showAll ? log : log.slice(0, 5)

  const add = async () => {
    if (!cleanNoteText(text)) return
    if (await run('note', () => addClientNote(client, text), 'Anotado')) setText('')
  }

  return (
    <>
      <SectionTitle>Anotações</SectionTitle>
      <div className="card p-4 space-y-3">
        <label htmlFor="client-note" className="sr-only">Nova anotação</label>
        <textarea
          id="client-note"
          className="input py-3 min-h-[72px]"
          maxLength={NOTE_MAX_LENGTH}
          placeholder="Ex.: gostou do batom nude, volta antes do casamento"
          value={text}
          onChange={e => setText(e.target.value)}
        />
        <button type="button" className="btn-soft w-full" aria-busy={busy === 'note'} disabled={!cleanNoteText(text) || !!busy} onClick={add}>
          {busy === 'note' ? 'Salvando…' : 'Anotar com a data de hoje'}
        </button>
        {log.length > 0 && (
          <ul className="divide-y divide-line -mx-4 border-t border-line">
            {visible.map(n => (
              <li key={n.id} className="flex items-start gap-2 pl-4 pr-1 py-2">
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] text-muted num">{formatDate(n.at)}</span>
                  <span className="block whitespace-pre-line break-words">{n.text}</span>
                </span>
                <button
                  type="button"
                  className="icon-btn text-muted shrink-0"
                  aria-label={`Apagar a anotação de ${formatDate(n.at)}`}
                  disabled={!!busy}
                  onClick={() => run(`del-${n.id}`, () => deleteClientNote(client, n.id), 'Anotação apagada')}
                >
                  <Trash2 size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {log.length > 5 && (
          <button type="button" className="btn-ghost text-brand w-full" onClick={() => setShowAll(v => !v)}>
            {showAll ? 'Mostrar menos' : `Ver todas (${log.length})`}
          </button>
        )}
      </div>
    </>
  )
}
