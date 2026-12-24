'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Copy, ExternalLink, ImagePlus } from 'lucide-react'
import Link from 'next/link'
import { useToast } from '@/app/providers'
import Sheet from '@/components/ui/Sheet'
import { ErrorState, Loading, Switch } from '@/components/ui/bits'
import { maskPhone, normalizeInstagram } from '@/lib/contact'
import { errorMessage, saveSetting } from '@/lib/firestore'
import { loadPage, photoSrc, previewHtml, publishPage, readPhoto, takePageOffline, type PageState } from '@/lib/pages'
import { useRefData } from '@/lib/refdata'
import { cleanPage, PAGE_LIMITS, toSlug } from '@/lib/domain/publicPage'
import { TIMES_DAYS } from '@/lib/domain/publicTimes'
import { SETTING_KEYS } from '@/lib/domain/messages'

const RETRY = 'O servidor não respondeu. Tente de novo daqui a pouco.'

const withoutProtocol = (url: string) => url.replace(/^https?:\/\//, '')

function OnlineCard({ link }: { link: string }) {
  const { addToast } = useToast()
  const copy = () => {
    const failed = () => addToast('error', 'Não foi possível copiar. Abra a página e copie o endereço.')
    if (!navigator.clipboard) return failed()
    navigator.clipboard.writeText(link).then(() => addToast('success', 'Link copiado'), failed)
  }
  return (
    <section className="card p-4 sm:p-5">
      <p className="eyebrow">No ar</p>
      <p className="font-semibold text-[17px] mt-1 break-all">{withoutProtocol(link)}</p>
      <p className="text-[15px] text-muted mt-1">Coloque este link no perfil do Instagram e nas mensagens.</p>
      <div className="flex gap-2 mt-3">
        <button type="button" className="btn-primary flex-1 px-3" onClick={copy}><Copy size={18} aria-hidden /> Copiar link</button>
        <a href={link} target="_blank" rel="noopener noreferrer" className="btn-soft flex-1 px-3">Abrir <ExternalLink size={18} aria-hidden /></a>
      </div>
    </section>
  )
}

function PageForm({ state, onChange }: { state: PageState; onChange: (state: PageState) => void }) {
  const { tenant, activeServices, texts, settings } = useRefData()
  const { addToast } = useToast()
  const { pagina: saved, molde } = state
  const [slug, setSlug] = useState(saved?.slug ?? toSlug(tenant.name))
  const [name, setName] = useState(saved?.name ?? tenant.name)
  const [city, setCity] = useState(saved?.city ?? '')
  const [about, setAbout] = useState(saved?.about ?? '')
  const [phone, setPhone] = useState(maskPhone(saved?.phone ?? ''))
  const [instagram, setInstagram] = useState(saved?.instagram ? `@${saved.instagram}` : '')
  const [photo, setPhoto] = useState(saved?.photo ?? null)
  /** Serviços que aparecem. Na primeira vez, todos; depois, só os que já estavam */
  const [shown, setShown] = useState(() => new Set((saved?.services ?? activeServices).map(s => s.id)))
  const [prices, setPrices] = useState(saved?.services.some(s => s.price !== null) ?? false)
  const [showTimes, setShowTimes] = useState(saved?.showTimes ?? false)
  const [inSearch, setInSearch] = useState(!saved?.hideFromSearch)
  const [booking, setBooking] = useState(saved?.booking ?? false)
  const [needHours, setNeedHours] = useState(false)
  const [busy, setBusy] = useState<'publish' | 'offline' | 'photo' | null>(null)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const draft = useMemo(() => ({
    slug: toSlug(slug), name, city, about, phone, instagram,
    services: activeServices.filter(s => shown.has(s.id)).map(s => ({ id: s.id, name: s.name, price: prices ? s.price : null })),
    showTimes,
    hideFromSearch: !inSearch,
    booking: showTimes && booking,
  }), [slug, name, city, about, phone, instagram, activeServices, shown, prices, showTimes, inSearch, booking])

  /** Há algo aqui, ou em Ajustes › Serviços, que ainda não está no ar */
  const changed = useMemo(() => {
    if (!saved?.online) return false
    try {
      const { online: _online, photo: savedPhoto, ...content } = saved
      return photo !== savedPhoto || JSON.stringify(cleanPage(draft)) !== JSON.stringify(cleanPage(content))
    } catch {
      return true
    }
  }, [draft, photo, saved])

  const attempt = async (kind: NonNullable<typeof busy>, action: () => Promise<void>) => {
    setError('')
    setBusy(kind)
    try {
      await action()
    } catch (err) {
      setError(errorMessage(err, RETRY))
    } finally {
      setBusy(null)
    }
  }

  const publish = () => attempt('publish', async () => {
    const page = cleanPage(draft)
    // Antes de publicar, já começa a mandar os horários (ou para de mandar)
    if (page.showTimes !== settings.publicTimes) await saveSetting(SETTING_KEYS.publicTimes, page.showTimes ? '1' : '')
    if (page.booking !== settings.pageBooking) await saveSetting(SETTING_KEYS.pageBooking, page.booking ? '1' : '')
    onChange(await publishPage(page, photo))
    addToast('success', 'Página publicada')
    window.scrollTo({ top: 0, behavior: 'smooth' }) // o link fica no alto
  })
  const offline = () => attempt('offline', async () => {
    onChange(await takePageOffline())
    if (settings.publicTimes) await saveSetting(SETTING_KEYS.publicTimes, '')
    if (settings.pageBooking) await saveSetting(SETTING_KEYS.pageBooking, '')
    addToast('success', 'Página fora do ar')
  })
  const choosePhoto = (file: File | undefined) => file && attempt('photo', async () => setPhoto(await readPhoto(file)))
  const showPreview = () => {
    setError('')
    try { setPreview(previewHtml(cleanPage(draft), photo)) } catch (err) { setError(errorMessage(err, RETRY)) }
  }
  const toggle = (id: string) => setShown(old => {
    const next = new Set(old)
    if (!next.delete(id)) next.add(id)
    return next
  })

  return (
    <form className="space-y-4" onChange={() => setError('')} onSubmit={e => { e.preventDefault(); publish() }}>
      <section className="card p-4 sm:p-5 space-y-5">
        <div className="flex items-center gap-4">
          <span className="w-24 h-[120px] rounded-t-full rounded-b-xl bg-soft text-brand overflow-hidden flex items-center justify-center shrink-0">
            {/* A foto já está no aparelho: não há o que otimizar */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo ? <img src={photoSrc(photo)} alt="Foto da página" className="w-full h-full object-cover" style={{ objectPosition: '50% 25%' }} /> : <ImagePlus size={28} aria-hidden />}
          </span>
          <div className="flex-1 flex flex-col gap-2">
            <button type="button" aria-busy={busy === 'photo'} className="btn-soft px-3" disabled={busy !== null} onClick={() => fileRef.current?.click()}>
              {busy === 'photo' ? 'Abrindo…' : photo ? 'Trocar foto' : 'Escolher foto'}
            </button>
            {photo && <button type="button" className="btn-ghost px-3" disabled={busy !== null} onClick={() => setPhoto(null)}>Tirar foto</button>}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { choosePhoto(e.target.files?.[0]); e.target.value = '' }} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="page-name">Nome na página</label>
          <input id="page-name" className="input" value={name} onChange={e => setName(e.target.value)} maxLength={PAGE_LIMITS.name} autoComplete="off" />
        </div>
        <div>
          <label className="label" htmlFor="page-slug">Endereço</label>
          <input
            id="page-slug"
            className="input"
            value={slug}
            onChange={e => setSlug(e.target.value)}
            onBlur={() => setSlug(toSlug(slug))}
            maxLength={60}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
          <p className="hint break-all">
            {withoutProtocol(molde.replace('{}', draft.slug || 'seu-nome'))}
            {saved && saved.slug !== draft.slug && <b className="block break-normal">O endereço antigo para de funcionar quando você publicar.</b>}
          </p>
        </div>
        <div>
          <label className="label" htmlFor="page-city">Cidade ou bairro <span className="font-normal text-muted">(opcional)</span></label>
          <input id="page-city" className="input" value={city} onChange={e => setCity(e.target.value)} maxLength={PAGE_LIMITS.city} autoComplete="off" />
        </div>
        <div>
          <label className="label" htmlFor="page-about">Apresentação <span className="font-normal text-muted">(opcional)</span></label>
          <textarea id="page-about" className="input py-3 min-h-[110px]" value={about} onChange={e => setAbout(e.target.value)} maxLength={PAGE_LIMITS.about} />
          <p className="hint">O que você faz e onde atende. {about.length} de {PAGE_LIMITS.about} letras.</p>
        </div>
      </section>

      <section className="card p-4 sm:p-5 space-y-5">
        <div>
          <label className="label" htmlFor="page-phone">WhatsApp</label>
          <input id="page-phone" className="input num" type="tel" inputMode="tel" placeholder="(11) 99999-9999" value={phone} onChange={e => setPhone(maskPhone(e.target.value))} autoComplete="off" />
          <p className="hint">Quem toca em um serviço abre uma conversa com a mensagem pronta. O número fica visível para todo mundo.</p>
        </div>
        <div>
          <label className="label" htmlFor="page-instagram">Instagram</label>
          <input id="page-instagram" className="input" placeholder="@usuario" value={instagram} onChange={e => setInstagram(normalizeInstagram(e.target.value))} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        </div>
      </section>

      <section className="card p-4 sm:p-5">
        <h2 className="font-semibold text-[17px]">Serviços na página</h2>
        {activeServices.length === 0 ? (
          <p className="text-[15px] text-muted mt-1">Cadastre em Ajustes › Serviços, por exemplo “{texts.examples.service}”. A página também funciona sem eles.</p>
        ) : (
          <>
            <p className="text-[15px] text-muted mt-1">Toque para tirar ou colocar.</p>
            <div className="flex flex-wrap gap-2 mt-3">
              {activeServices.map(s => (
                <button key={s.id} type="button" className="chip max-w-full" aria-pressed={shown.has(s.id)} onClick={() => toggle(s.id)}>
                  <span className="truncate">{s.name}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 border-t border-line mt-4 pt-3">
              <label htmlFor="pagina-precos" className="flex-1 cursor-pointer">Mostrar os preços</label>
              <Switch id="pagina-precos" checked={prices} onChange={setPrices} label="Mostrar os preços" />
            </div>
          </>
        )}
      </section>

      <section className="card p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <label htmlFor="pagina-horarios" className="flex-1 cursor-pointer">
            <span className="block font-semibold text-[17px]">Mostrar horários livres</span>
            <span className="block text-[15px] text-muted">
              Os próximos {TIMES_DAYS} dias, de hora em hora, dentro do seu horário de trabalho. Tocar num horário abre a
              conversa com o dia e a hora; quem confirma é você. Vai só dia e hora, nunca o nome de quem está marcado.
            </span>
          </label>
          <Switch id="pagina-horarios" checked={showTimes} onChange={v => (v && !settings.hasWorkingHours ? setNeedHours(true) : setShowTimes(v))} label="Mostrar horários livres" />
        </div>
        {!settings.hasWorkingHours && (needHours || showTimes) && (
          <p role="alert" className="text-[15px] text-goldink bg-goldbg rounded-2xl px-4 py-3 mt-3">
            Antes, salve o seu horário de trabalho em{' '}
            <Link href="/settings?tab=agenda" className="font-semibold underline">Ajustes › Horário de trabalho</Link>.
            Sem ele, a página mostraria todos os dias, das 6h às 21h.
          </p>
        )}
        {showTimes && (
          <div className="flex items-center gap-3 mt-4 pt-4 border-t border-line">
            <label htmlFor="pagina-pedidos" className="flex-1 cursor-pointer">
              <span className="block font-semibold text-[17px]">Clientes pedem o horário pela página</span>
              <span className="block text-[15px] text-muted">
                Tocar num horário abre um formulário: a cliente escolhe o serviço e manda nome e WhatsApp. O pedido aparece na
                tela Hoje para você aceitar ou recusar, e o horário só fica marcado quando você aceita.
              </span>
            </label>
            <Switch id="pagina-pedidos" checked={booking} onChange={setBooking} label="Clientes pedem o horário pela página" />
          </div>
        )}
      </section>

      <section className="card p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <label htmlFor="pagina-busca" className="flex-1 cursor-pointer">
            <span className="block font-semibold text-[17px]">Aparecer no Google</span>
            <span className="block text-[15px] text-muted">
              Quem procurar o seu nome ou o seu serviço na sua cidade pode achar a página. Desligado, ela só abre por quem
              tem o link.
            </span>
          </label>
          <Switch id="pagina-busca" checked={inSearch} onChange={setInSearch} label="Aparecer no Google" />
        </div>
      </section>

      <div className="space-y-2">
        {error && <p role="alert" className="text-[15px] text-red-600 dark:text-red-400">{error}</p>}
        {changed && <p className="text-[15px] text-goldink bg-goldbg rounded-2xl px-4 py-3">Há mudanças que ainda não estão no ar.</p>}
        <div className="flex gap-2">
          <button type="button" className="btn-soft flex-1 px-3" disabled={busy !== null} onClick={showPreview}>Ver como fica</button>
          <button type="submit" aria-busy={busy === 'publish'} className="btn-primary flex-1 px-3" disabled={busy !== null || (saved?.online && !changed)}>
            {busy === 'publish' ? 'Publicando…' : 'Publicar'}
          </button>
        </div>
        {saved?.online && (
          <button type="button" aria-busy={busy === 'offline'} className="btn-danger w-full" disabled={busy !== null} onClick={offline}>
            {busy === 'offline' ? 'Tirando…' : 'Tirar do ar'}
          </button>
        )}
      </div>

      <Sheet open={preview !== ''} onClose={() => setPreview('')} title="Como vai ficar" subtitle="Prévia: ainda não está no ar">
        {/* Sem permissões: na prévia, nenhum link abre */}
        <iframe title="Prévia da página" srcDoc={preview} sandbox="" className="w-full h-[68dvh] rounded-2xl border border-line bg-white" />
      </Sheet>
    </form>
  )
}

/** Ajustes › Minha página: a página pública do espaço, com foto, contatos e serviços. */
export default function PublicPagePanel() {
  const { ready } = useRefData()
  const [state, setState] = useState<PageState | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    setError('')
    loadPage().then(setState, err => setError(errorMessage(err, RETRY)))
  }, [])
  useEffect(load, [load])

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!state || !ready) return <Loading label="Buscando a sua página…" />
  return (
    <div className="space-y-4">
      {state.pagina?.online ? <OnlineCard link={state.molde.replace('{}', state.pagina.slug)} /> : (
        <p className="text-[15px] text-muted px-1">
          {state.pagina
            ? 'A sua página está fora do ar. O endereço continua guardado para você.'
            : 'Uma página com os seus serviços e contatos, para colocar no perfil do Instagram. Ninguém vê nada até você publicar, e os dados de clientes nunca aparecem.'}
        </p>
      )}
      <PageForm state={state} onChange={setState} />
    </div>
  )
}
