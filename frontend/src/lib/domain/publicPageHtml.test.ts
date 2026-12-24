import { describe, expect, it } from 'vitest'
import { cleanPage } from './publicPage'
import { renderMissing, renderPage, type PageContext } from './publicPageHtml'
import { pageDays } from './publicTimes'

const page = cleanPage({
  slug: 'ana', name: 'Ana Exemplo', city: 'São Paulo', about: 'Maquiagem para festas.', phone: '00900000000', instagram: 'ana.exemplo',
  services: [{ id: 's1', name: 'Maquiagem social', price: 150 }, { id: 's2', name: 'Noiva', price: null }, { id: 's3', name: 'Curso', price: 89.9 }],
})
const context: PageContext = { platform: 'Blush', platformUrl: 'https://exemplo.com.br', url: 'https://ana.exemplo.com.br', photo: 'https://ana.exemplo.com.br/foto?v=1', assets: '' }
const text = (html: string) => html.replace(/<style>[\s\S]*?<\/style>|<[^>]+>/g, '').replace(/ /g, ' ')

describe('página pública', () => {
  it('mostra os dados, e preço só onde existe', () => {
    const html = renderPage(page, context)
    expect(text(html)).toMatch(/São Paulo\s+Ana Exemplo\s+Maquiagem para festas\./)
    expect(text(html)).toMatch(/Maquiagem socialR\$ 150\s+Noiva\s+CursoR\$ 89,90/)
    expect(html).toContain('<title>Ana Exemplo - São Paulo</title>')
    expect(html).toContain('<meta property="og:image" content="https://ana.exemplo.com.br/foto?v=1">')
  })

  it('sem foto, o link usa a imagem padrão para a prévia não chegar só com texto', () => {
    const withPhoto = renderPage(page, { ...context, shareImage: 'https://ana.exemplo.com.br/compartilhar.png' })
    expect(withPhoto).not.toContain('compartilhar.png')
    expect(withPhoto).toContain('<meta name="twitter:card" content="summary_large_image">')
    const without = renderPage(page, { ...context, photo: '', shareImage: 'https://ana.exemplo.com.br/compartilhar.png' })
    expect(without).toContain('<meta property="og:image" content="https://ana.exemplo.com.br/compartilhar.png">')
    expect(without).toContain('<meta property="og:image:width" content="1200">')
    // Na prévia do app (sem endereço) nada disso entra
    expect(renderPage(page, { ...context, url: '', shareImage: 'x.png' })).not.toContain('og:image')
  })

  it('o rodapé convida outras profissionais; na prévia do app, sem link', () => {
    expect(renderPage(page, context)).toContain('<a href="https://exemplo.com.br">É profissional de beleza? Faça a sua página</a>')
    const preview = renderPage(page, { ...context, platformUrl: '' })
    expect(preview).toContain('<footer>Página feita com Blush</footer>')
  })

  it('cada serviço abre o WhatsApp com a mensagem pronta', () => {
    const links = [...renderPage(page, context).matchAll(/href="(https:\/\/wa\.me[^"]+)"/g)].map(m => decodeURIComponent(m[1]))
    expect(links[0]).toBe('https://wa.me/5500900000000?text=Oi! Vi a sua página e quero agendar um horário.')
    expect(links[1]).toBe('https://wa.me/5500900000000?text=Oi! Vi a sua página e quero agendar: Maquiagem social.')
  })

  it('funciona com o mínimo: só nome e Instagram', () => {
    const html = renderPage(cleanPage({ slug: 'ana', name: 'ana', instagram: 'ana' }), { ...context, url: '', photo: '', platformUrl: '' })
    expect(html).not.toMatch(/wa\.me|og:|canonical|<img|Serviços<|undefined|null/)
    expect(text(html)).toContain('Agendar pelo Instagram')
    expect(html).toContain('<span aria-hidden="true">A</span>')
    // Sem foto, a página usa o arco pequeno no celular; com foto, não muda
    expect(html).toContain('<main class="page plain">')
    expect(renderPage(page, context)).toContain('<main class="page">')
  })

  it('o que a pessoa escreve nunca vira código', () => {
    const evil = `"><script>alert(1)</script>'&`
    const html = renderPage(cleanPage({ ...page, name: evil, city: evil, about: evil, services: [{ id: 's', name: evil, price: 1 }] }), { ...context, photo: evil })
    expect(html).not.toContain(evil)
    expect(html).not.toContain('<script')
    expect(text(html)).toContain('&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;&#39;&amp;')
  })

  it('endereço sem página não aparece nas buscas', () => {
    expect(renderMissing('')).toContain('noindex')
  })

  it('horários livres só quando a página mostra, com a conversa pronta', () => {
    const times = pageDays(['2026-12-24T09:00-03:00', '2026-12-24T14:00-03:00'])
    expect(renderPage(page, { ...context, days: times })).not.toContain('Horários livres')
    const html = renderPage({ ...page, showTimes: true }, { ...context, days: times })
    expect(text(html)).toMatch(/Horários livres[\s\S]*Qui, 24\/12\s+09:0014:00/)
    expect(html).toContain(encodeURIComponent('para quinta, 24/12, às 14:00'))
    const insta = renderPage({ ...page, phone: '', showTimes: true }, { ...context, days: times })
    expect(insta).toContain('href="https://ig.me/m/ana.exemplo"')
  })

  it('serviços antes dos horários, e só os primeiros dias abertos', () => {
    const times = pageDays(['2026-12-24T09:00-03:00', '2026-12-25T09:00-03:00', '2026-12-26T09:00-03:00', '2026-12-27T09:00-03:00', '2026-12-28T09:00-03:00'])
    const html = renderPage({ ...page, showTimes: true }, { ...context, days: times })
    expect(html.indexOf('<h2>Serviços</h2>')).toBeLessThan(html.indexOf('<h2>Horários livres</h2>'))
    const [open, more] = html.split('<details class="more">')
    expect(open).toContain('Sáb, 26/12')
    expect(open).not.toContain('Dom, 27/12')
    expect(more).toContain('Ver mais 2 dias')
    expect(more).toContain('Seg, 28/12')
    const few = renderPage({ ...page, showTimes: true }, { ...context, days: times.slice(0, 3) })
    expect(few).not.toContain('<details')
  })
})
