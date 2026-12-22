'use client'

import { useState } from 'react'
import { FileUp } from 'lucide-react'
import { useToast } from '@/app/providers'
import { errorMessage, importClients } from '@/lib/firestore'
import { useRefData } from '@/lib/refdata'
import { QUEUED_MESSAGE } from '@/lib/useWrite'
import { plural } from '@/lib/domain/text'
import { formatBirthday } from '@/lib/domain/clients'
import { IMPORT_MAX, parseContactsFile, planImport, type ImportPlan } from '@/lib/domain/importContacts'

/** Ajustes › Importar contatos: lê o arquivo no aparelho, mostra o que vai entrar e só grava ao confirmar. */
export default function ImportPanel() {
  const ref = useRefData()
  const { addToast } = useToast()
  const [fileName, setFileName] = useState('')
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState<number | null>(null)

  const read = async (file: File | undefined) => {
    setPlan(null); setError(''); setDone(null)
    if (!file) return
    if (file.size > 10 * 1024 * 1024) return setError('Arquivo grande demais (máximo 10 MB).')
    setFileName(file.name)
    try {
      const rows = parseContactsFile(await file.text())
      if (rows.length === 0) return setError('Não achamos contatos neste arquivo. Use um .vcf do celular ou um .csv com nome e telefone.')
      setPlan(planImport(rows, ref.clients))
    } catch {
      setError('Não deu para ler este arquivo.')
    }
  }

  const run = async () => {
    if (!plan?.add.length) return
    setDone(0)
    try {
      const result = await importClients(plan.add, setDone)
      addToast(result === 'queued' ? 'info' : 'success', result === 'queued' ? QUEUED_MESSAGE : `${plural(plan.add.length, 'contato importado', 'contatos importados')}`)
      setPlan(null); setFileName('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setDone(null)
    }
  }

  const importing = done !== null

  return (
    <section className="card p-4 sm:p-5 space-y-4">
      <div>
        <h3 className="font-semibold text-[17px]">Importar contatos</h3>
        <p className="text-[15px] text-muted">
          Use o arquivo .vcf que o celular exporta (Contatos › Exportar) ou uma planilha .csv com nome e telefone.
          Só entra quem tem celular com DDD. Quem já está cadastrado fica de fora.
        </p>
      </div>
      <label className="btn-soft w-full cursor-pointer focus-within:ring-2 focus-within:ring-brand">
        <FileUp size={20} /> {fileName || 'Escolher arquivo'}
        <input
          type="file"
          accept=".vcf,.csv,text/vcard,text/x-vcard,text/csv"
          className="sr-only"
          aria-label="Arquivo de contatos"
          disabled={importing}
          onChange={e => { void read(e.target.files?.[0]); e.target.value = '' }}
        />
      </label>
      {error && <p className="text-[15px] text-red-600 dark:text-red-400" role="alert">{error}</p>}
      {plan && (
        <div className="space-y-3">
          <ul className="text-[15px] space-y-1" aria-label="Resumo do arquivo">
            <li><b>{plural(plan.add.length, 'contato novo', 'contatos novos')}</b></li>
            {plan.duplicates > 0 && <li className="text-muted">{plural(plan.duplicates, 'já cadastrado ou repetido', 'já cadastrados ou repetidos')}</li>}
            {plan.invalid > 0 && <li className="text-muted">{plural(plan.invalid, 'sem nome ou sem celular com DDD', 'sem nome ou sem celular com DDD')}</li>}
            {plan.overLimit > 0 && <li className="text-goldink">Passou de {IMPORT_MAX}: {plan.overLimit} ficam para uma próxima vez.</li>}
          </ul>
          {plan.add.length > 0 && (
            <>
              <ul className="rounded-2xl border border-line divide-y divide-line max-h-64 overflow-y-auto text-[15px]" aria-label="Contatos que vão entrar">
                {plan.add.slice(0, 50).map(r => (
                  <li key={r.phone} className="px-3 py-2">
                    <span className="font-semibold">{r.firstName} {r.lastName}</span>
                    <span className="block text-muted num">{r.phone}{r.birthday && ` · aniversário ${formatBirthday(r.birthday)}`}</span>
                  </li>
                ))}
                {plan.add.length > 50 && <li className="px-3 py-2 text-muted">e mais {plan.add.length - 50}</li>}
              </ul>
              <p className="hint">Cadastre só quem já é sua cliente ou pediu contato: a pessoa precisa saber que os dados estão com você.</p>
              <button type="button" className="btn-primary w-full" aria-busy={importing} disabled={importing} onClick={run}>
                {importing ? `Importando… ${done} de ${plan.add.length}` : `Importar ${plural(plan.add.length, 'contato', 'contatos')}`}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  )
}
