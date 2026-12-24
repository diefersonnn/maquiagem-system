'use client'

import { useEffect, useState } from 'react'
import { saveSetting } from '@/lib/firestore'
import { useRefData } from '@/lib/refdata'
import { useWrite } from '@/lib/useWrite'
import { SETTING_KEYS } from '@/lib/domain/messages'
import { normalizePixKey, PIX_KIND_LABEL, pixText } from '@/lib/domain/pix'

/** Ajustes › Pix para o sinal: a chave que vai no Pix copia e cola dos pedidos de sinal. */
export default function PixPanel() {
  const { settings, tenant } = useRefData()
  const { busy, run } = useWrite()
  const saved = settings.pix
  const [key, setKey] = useState(saved?.key ?? '')
  const [name, setName] = useState(saved?.name ?? tenant.name)
  const [city, setCity] = useState(saved?.city ?? '')
  const [tried, setTried] = useState(false)

  useEffect(() => {
    if (!saved) return
    setKey(saved.key)
    setName(saved.name)
    setCity(saved.city)
  }, [saved])

  const parsed = normalizePixKey(key)
  const nameOk = !!pixText(name, 25)
  const cityOk = !!pixText(city, 15)
  const changed = !saved || parsed?.key !== saved.key || name.trim() !== saved.name || city.trim() !== saved.city

  const save = () => {
    setTried(true)
    if (!parsed || !nameOk || !cityOk) return
    run('save', () => saveSetting(SETTING_KEYS.pix, JSON.stringify({ key: parsed.key, name: name.trim(), city: city.trim() })), 'Chave Pix salva')
  }

  return (
    <div className="space-y-4">
      <p className="text-[15px] text-muted">
        Com a chave salva, cada atendimento ganha o botão <strong>Pedir sinal por Pix</strong>: a cliente recebe no WhatsApp o Pix copia e cola com o valor.
        O dinheiro vai direto para a sua conta, sem taxa. Quando cair, toque em <strong>Recebi o sinal</strong>.
      </p>
      <form className="card p-4 sm:p-5 space-y-3" onSubmit={e => { e.preventDefault(); save() }} noValidate>
        <div>
          <label htmlFor="pix-key" className="font-semibold">Chave Pix</label>
          <input
            id="pix-key"
            className="input mt-1"
            value={key}
            onChange={e => setKey(e.target.value)}
            placeholder="Celular, CPF, CNPJ, e-mail ou chave aleatória"
            autoComplete="off"
            aria-invalid={tried && !parsed}
            aria-describedby="pix-key-info"
          />
          <p id="pix-key-info" className={`text-[14px] mt-1 ${tried && !parsed ? 'text-red-600 dark:text-red-400' : 'text-muted'}`}>
            {parsed ? `${PIX_KIND_LABEL[parsed.kind]}: ${parsed.key}` : tried ? 'Confira a chave: não parece celular, CPF, CNPJ, e-mail nem chave aleatória.' : 'Celular com DDD, CPF, CNPJ, e-mail ou chave aleatória.'}
          </p>
        </div>
        <div>
          <label htmlFor="pix-name" className="font-semibold">Nome de quem recebe</label>
          <input id="pix-name" className="input mt-1" value={name} onChange={e => setName(e.target.value)} maxLength={60} autoComplete="name" aria-invalid={tried && !nameOk} />
          <p className="text-[14px] text-muted mt-1">Aparece para a cliente no app do banco. Use o nome da conta.</p>
        </div>
        <div>
          <label htmlFor="pix-city" className="font-semibold">Cidade</label>
          <input id="pix-city" className="input mt-1" value={city} onChange={e => setCity(e.target.value)} maxLength={40} autoComplete="address-level2" aria-invalid={tried && !cityOk} />
          {tried && !cityOk && <p className="text-[14px] text-red-600 dark:text-red-400 mt-1">Informe a cidade.</p>}
        </div>
        <button type="submit" aria-busy={!!busy} className="btn-primary w-full" disabled={!!busy || !changed}>
          {busy ? 'Salvando…' : 'Salvar chave Pix'}
        </button>
      </form>
    </div>
  )
}
