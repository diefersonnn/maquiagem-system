/**
 * O HTML da página pública: sem JavaScript, para abrir rápido em qualquer celular.
 * O servidor das páginas (pasta pagina/) monta com ele o que vai ao ar, e o app, a prévia.
 * Só tipos podem ser importados aqui.
 */
import type { PublicPage } from './publicPage'
import type { TimeParts } from './publicTimes'

export interface PageContext {
  /** Nome da plataforma, no rodapé */
  platform: string
  /** Página da plataforma, ou vazio para o rodapé ficar sem link */
  platformUrl: string
  /** Endereço completo desta página, sem barra no fim, ou vazio na prévia */
  url: string
  /** Endereço da foto, ou vazio */
  photo: string
  /** Imagem da prévia do link (WhatsApp, Instagram) quando não há foto, 1200x630 */
  shareImage?: string
  /** De onde vêm as fontes: vazio é o próprio endereço */
  assets: string
  /** Horários livres que ainda vão acontecer, por dia, já com a mensagem (ver publicTimes.ts) */
  days?: { label: string; times: { time: string; message: string; iso: string }[] }[]
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
/** Tudo o que a profissional escreve passa por aqui: vira texto, nunca código. */
/** Dias com horários que a página mostra abertos; os outros ficam em "Ver mais dias" */
export const TIMES_SHOWN_DAYS = 3

export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, c => ENTITIES[c])

const money = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: Number.isInteger(value) ? 0 : 2 })

const whatsapp = (phone: string, message: string) => `https://wa.me/55${phone}?text=${encodeURIComponent(message)}`

// .plain: página sem foto. No celular, o arco fica pequeno ao lado da cidade, para os serviços caberem na primeira tela
const css = (assets: string) => `
@font-face{font-family:Fraunces;src:url(${assets}/fontes/fraunces.woff2) format("woff2");font-weight:100 900;font-display:swap}
@font-face{font-family:Figtree;src:url(${assets}/fontes/figtree.woff2) format("woff2");font-weight:300 900;font-display:swap}
:root{color-scheme:light;--mag:#be185d;--soft:#fbdfe9;--paper:#fffafb;--wine:#3a0a20;--muted:#6b5560;--line:#d9a9bb}
*{box-sizing:border-box;min-width:0}
html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;background:var(--paper);color:var(--wine);font:17px/1.5 Figtree,system-ui,sans-serif;overflow-wrap:anywhere}
h1,h2{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.02em;text-wrap:balance;margin:0}
h1{font-size:clamp(36px,10.5vw,60px);line-height:1.02}
h2{font-size:28px;line-height:1.1}
p{margin:0}a{color:inherit}
:focus-visible{outline:3px solid var(--mag);outline-offset:3px;border-radius:6px}
main{flex:1;width:min(1080px,100%);margin-inline:auto;padding-bottom:56px}
.pic{height:min(92vw,420px);padding:28px 24px 0;background:linear-gradient(var(--soft) 62%,transparent 0)}
.pic>*{display:block;width:auto;max-width:100%;height:100%;aspect-ratio:4/5;margin-inline:auto;border-radius:999px 999px 20px 20px;object-fit:cover;object-position:50% 25%;background:#fff;box-shadow:0 0 0 7px #fff,0 0 0 8px var(--line)}
.pic>span{display:grid;place-items:center;font:600 84px/1 Fraunces,Georgia,serif;color:var(--mag)}
.who{padding:34px 24px 0}
.city{color:var(--mag);font-weight:700;margin-bottom:8px}
.about{margin-top:16px;font-size:18px;white-space:pre-line}
.go{display:grid;gap:10px;margin-top:26px}
.b{display:flex;align-items:center;justify-content:center;text-align:center;min-height:56px;padding:8px 24px;border-radius:28px;font-weight:700;text-decoration:none;box-shadow:inset 0 0 0 2px var(--mag);color:var(--mag)}
.b:hover{background:var(--soft)}
.b.main{background:var(--mag);color:#fff}.b.main:hover{background:#9d124b}
.list{padding:48px 24px 0}
.list p{color:var(--muted);margin-top:6px}
ul{list-style:none;margin:18px 0 0;padding:0}
.row{display:flex;align-items:baseline;gap:8px;min-height:52px;padding:12px 0;text-decoration:none;font-weight:600}
.row i{flex:1;min-width:20px;border-bottom:2px dotted var(--line)}
.row b{flex:none;font-weight:700;color:var(--mag);white-space:nowrap}
a.row:hover span{text-decoration:underline}
.times{padding:48px 24px 0}
.times p{color:var(--muted);margin-top:6px}
.day{margin-top:18px}
.day h3{margin:0 0 8px;font-size:16px;font-weight:700}
.slots{display:flex;flex-wrap:wrap;gap:8px}
.t{display:inline-flex;align-items:center;min-height:48px;padding:0 18px;border-radius:24px;box-shadow:inset 0 0 0 2px var(--line);font-weight:700;text-decoration:none;font-variant-numeric:tabular-nums}
a.t:hover{background:var(--soft)}
.more{margin-top:18px}
.more summary{display:inline-flex;align-items:center;min-height:48px;padding:0 20px;border-radius:24px;box-shadow:inset 0 0 0 2px var(--mag);color:var(--mag);font-weight:700;cursor:pointer;list-style:none}
.more summary::-webkit-details-marker{display:none}
.more[open] summary{display:none}
form.ask{padding:32px 24px 0;display:grid;gap:22px;max-width:560px}
.ask h1{font-size:clamp(30px,8vw,44px)}
.ask .when{font-size:20px;font-weight:700;color:var(--mag)}
.ask fieldset{border:0;margin:0;padding:0;display:grid;gap:8px}
.ask legend,.ask label.l{font-weight:700;margin-bottom:6px}
.ask .opt{display:flex;align-items:center;gap:12px;min-height:52px;padding:10px 16px;border-radius:16px;box-shadow:inset 0 0 0 2px var(--line);cursor:pointer}
.ask .opt:has(input:checked){box-shadow:inset 0 0 0 2px var(--mag);background:var(--soft)}
.ask .opt input{width:22px;height:22px;accent-color:var(--mag);flex:none}
.ask .opt span{flex:1}.ask .opt b{color:var(--mag);white-space:nowrap}
.ask input[type=text],.ask input[type=tel],.ask textarea{width:100%;min-height:52px;padding:12px 16px;border-radius:16px;border:2px solid var(--line);background:#fff;color:inherit;font:inherit}
.ask textarea{min-height:88px;resize:vertical}
.ask .hint{color:var(--muted);font-size:15px;margin-top:6px}
.ask .err{padding:12px 16px;border-radius:16px;background:#fdecc8;color:#6b3d00;font-weight:600}
.ask button{border:0;font:inherit;cursor:pointer;width:100%}
.ask .trap{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.sent{display:grid;gap:16px;padding:56px 24px;max-width:560px;margin-inline:auto}
footer{padding:22px 24px;text-align:center;font-size:15px;color:var(--muted);border-top:1px solid var(--soft)}
footer a{display:inline-block;padding-block:8px;color:var(--mag);font-weight:700}
.none{display:grid;place-content:center;gap:14px;padding:56px 24px;text-align:center}
@media(max-width:819.98px){
.plain{display:grid;grid-template-columns:auto 1fr;column-gap:16px;align-items:center;align-content:start;padding-inline:24px}
.plain .pic{height:108px;padding:32px 0 0;background:none}
.plain .pic>span{height:76px;width:64px;border-radius:32px 32px 10px 10px;background:var(--soft);box-shadow:none;font-size:34px}
.plain .who{display:contents}
.plain .who>*,.plain .list,.plain .times{grid-column:1/-1;padding-inline:0}
.plain .who>.city{grid-column:2;margin:32px 0 0}
.plain h1{margin-top:20px}
}
@media(min-width:820px){
.times{padding:52px 0 0}
main.page{display:grid;grid-template-columns:minmax(0,.85fr) minmax(0,1fr);grid-template-rows:auto 1fr;column-gap:72px;padding:64px 32px}
.pic{grid-row:1/3;height:auto;padding:0 0 8px;background:none}
.pic>*{width:calc(100% - 16px);height:auto;margin-top:8px}
.pic>span{width:70%;font-size:150px}
.who{padding:20px 0 0}.list{padding:52px 0 0}
.go{grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}
}`

const document = (head: string, body: string, context: Pick<PageContext, 'assets'>) => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#fbdfe9">
<link rel="icon" href="${context.assets}/icon.svg" type="image/svg+xml">
${head}
<style>${css(context.assets)}</style>
</head>
<body>
${body}
</body>
</html>
`

/**
 * O que o Google lê para entender a página (JSON-LD): quem é, a cidade e os serviços com preço, o que ajuda na busca
 * por região ("maquiadora em <cidade>"). O "<" vira \u003c, para nenhum texto fechar a tag <script> antes da hora.
 * É um bloco de dados, não código: a política de conteúdo da página (sem script-src) não precisa liberar nada.
 */
function structuredData(page: PublicPage, url: string, photo: string): string {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'HealthAndBeautyBusiness',
    name: page.name,
    url: `${url}/`,
    ...(page.about && { description: page.about }),
    ...(photo && { image: photo }),
    ...(page.city && { areaServed: page.city }),
    ...(page.phone && { telephone: `+55${page.phone}` }),
    ...(page.instagram && { sameAs: [`https://www.instagram.com/${page.instagram}`] }),
    ...(page.services.length > 0 && {
      makesOffer: page.services.map(s => ({
        '@type': 'Offer',
        itemOffered: { '@type': 'Service', name: s.name },
        ...(s.price !== null && { price: s.price.toFixed(2), priceCurrency: 'BRL' }),
      })),
    }),
  }
  return `\n<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`
}

/**
 * O rodapé é o único caminho das clientes até a plataforma: convida outras profissionais a fazer a página.
 * As visitas que vêm daqui aparecem no Web Analytics do site, em Referers, com o endereço da página.
 */
const footer = (platform: string, url: string) => url
  ? `Página feita com ${platform}<br><a href="${url}">É profissional de beleza? Faça a sua página</a>`
  : `Página feita com ${platform}`

/** A foto da profissional, ou a imagem padrão: sem imagem, o link chega no WhatsApp só com texto. */
function shareImage(photo: string, fallback: string, name: string): string {
  const image = photo || fallback
  if (!image) return ''
  return `
<meta property="og:image" content="${image}">${photo ? '' : `
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">`}
<meta property="og:image:alt" content="${photo ? `Foto de ${name}` : 'Serviços e horários para agendar'}">
<meta name="twitter:card" content="summary_large_image">`
}

export function renderPage(page: PublicPage, context: PageContext): string {
  const name = escapeHtml(page.name), city = escapeHtml(page.city), photo = escapeHtml(context.photo)
  const title = `${name}${city && ` - ${city}`}`
  const summary = escapeHtml(page.about.replace(/\s+/g, ' ')) || 'Serviços e contato para agendar.'
  const share = context.url && `
<link rel="canonical" href="${context.url}/">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${summary}">
<meta property="og:url" content="${context.url}/">${shareImage(photo, escapeHtml(context.shareImage ?? ''), name)}${structuredData(page, context.url, context.photo)}`
  const link = (href: string, className: string, text: string) =>
    `<a class="${className}" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`

  const services = page.services.map(s => {
    const content = `<span>${escapeHtml(s.name)}</span>${s.price === null ? '' : `<i></i><b>${money(s.price)}</b>`}`
    return `<li>${page.phone
      ? link(whatsapp(page.phone, `Oi! Vi a sua página e quero agendar: ${s.name}.`), 'row', content)
      : `<div class="row">${content}</div>`}</li>`
  })
  const platform = escapeHtml(context.platform)
  // Horário tocado abre a conversa já com o dia e a hora; só pelo Instagram, abre o direct
  const days = page.showTimes && (page.phone || page.instagram) ? context.days ?? [] : []
  // Com os pedidos ligados, o horário leva ao formulário da própria página, sem sair para o WhatsApp
  const booking = page.booking && page.services.length > 0
  const slotLink = (t: (typeof days)[number]['times'][number]) => booking
    ? `<a class="t" href="${escapeHtml(`${context.url}/marcar?h=${encodeURIComponent(t.iso)}`)}">${escapeHtml(t.time)}</a>`
    : link(page.phone ? whatsapp(page.phone, t.message) : `https://ig.me/m/${page.instagram}`, 't', escapeHtml(t.time))
  const slots = (d: (typeof days)[number]) => `<div class="day">
<h3>${escapeHtml(d.label)}</h3>
<div class="slots">${d.times.map(slotLink).join('')}</div>
</div>`
  // Os primeiros dias à vista; o resto abre em "Ver mais dias", sem JavaScript, para a página não ficar enorme no celular
  const first = days.slice(0, TIMES_SHOWN_DAYS), rest = days.slice(TIMES_SHOWN_DAYS)
  const timesSection = days.length === 0 ? '' : `<section class="times">
<h2>Horários livres</h2>
<p>${booking ? `Toque num horário, escolha o serviço e mande o pedido. ${escapeHtml(page.name)} confirma pelo WhatsApp.` : `Toque num horário para pedir. ${page.phone ? 'A conversa abre com o dia e a hora.' : 'Mande o dia e a hora no direct.'}`}</p>
${first.map(slots).join('\n')}${rest.length === 0 ? '' : `
<details class="more"><summary>Ver mais ${rest.length === 1 ? '1 dia' : `${rest.length} dias`}</summary>
${rest.map(slots).join('\n')}
</details>`}
</section>
`
  const servicesSection = services.length === 0 ? '' : `<section class="list">
<h2>Serviços</h2>
${page.phone ? '<p>Toque em um serviço para pedir o horário.</p>\n' : ''}<ul>
${services.join('\n')}
</ul>
</section>
`

  return document(`<title>${title}</title>
<meta name="description" content="${summary}">${page.hideFromSearch ? '\n<meta name="robots" content="noindex">' : ''}${share}`, `<main class="page${photo ? '' : ' plain'}">
<div class="pic">${photo ? `<img src="${photo}" alt="Foto de ${name}">` : `<span aria-hidden="true">${escapeHtml([...page.name][0].toLocaleUpperCase('pt-BR'))}</span>`}</div>
<div class="who">
${city && `<p class="city">${city}</p>\n`}<h1>${name}</h1>
${page.about && `<p class="about">${escapeHtml(page.about)}</p>\n`}<div class="go">
${[
    page.phone && link(whatsapp(page.phone, 'Oi! Vi a sua página e quero agendar um horário.'), 'b main', 'Agendar pelo WhatsApp'),
    page.instagram && link(`https://www.instagram.com/${page.instagram}`, page.phone ? 'b' : 'b main', page.phone ? 'Ver o Instagram' : 'Agendar pelo Instagram'),
  ].filter(Boolean).join('\n')}
</div>
</div>
${servicesSection}${timesSection}</main>
<footer>${footer(platform, context.platformUrl)}</footer>`, context)
}

const footer = (context: Pick<PageContext, 'platform' | 'platformUrl'>) => {
  const platform = escapeHtml(context.platform)
  return `<footer>Página feita com ${context.platformUrl ? `<a href="${context.platformUrl}">${platform}</a>` : platform}</footer>`
}

/** Formulário do pedido de horário, sem JavaScript. Os campos voltam preenchidos quando algo falta. */
export function renderBookingForm(
  page: PublicPage,
  context: Omit<PageContext, 'photo' | 'days'> & { at: TimeParts; error?: string; values?: Record<string, string> },
): string {
  const v = context.values ?? {}
  const val = (key: string) => escapeHtml(v[key] ?? '')
  const name = escapeHtml(page.name)
  const when = `${context.at.longWeekday}, ${context.at.date}, às ${context.at.time}`
  const options = page.services.map(s => `<label class="opt"><input type="radio" name="servico" value="${escapeHtml(s.id)}" required${v.servico === s.id || page.services.length === 1 ? ' checked' : ''}><span>${escapeHtml(s.name)}</span>${s.price === null ? '' : `<b>${money(s.price)}</b>`}</label>`)
  return document(`<title>Pedir horário - ${name}</title>\n<meta name="robots" content="noindex">`, `<main>
<form class="ask" method="post" action="${escapeHtml(`${context.url}/marcar`)}">
<p class="city">${name}</p>
<h1>Pedir horário</h1>
<p class="when">${escapeHtml(capitalizeFirst(when))}</p>
${context.error ? `<p class="err" role="alert">${escapeHtml(context.error)}</p>\n` : ''}<input type="hidden" name="h" value="${escapeHtml(context.at.iso)}">
<fieldset><legend>Serviço</legend>
${options.join('\n')}
</fieldset>
<div><label class="l" for="nome">Seu nome</label>
<input type="text" id="nome" name="nome" required maxlength="60" autocomplete="name" value="${val('nome')}"></div>
<div><label class="l" for="whatsapp">Seu WhatsApp, com DDD</label>
<input type="tel" id="whatsapp" name="whatsapp" required inputmode="tel" autocomplete="tel-national" placeholder="(11) 98765-4321" value="${val('whatsapp')}">
<p class="hint">${name} responde por aqui para confirmar.</p></div>
<div><label class="l" for="obs">Quer avisar algo? (opcional)</label>
<textarea id="obs" name="obs" maxlength="200">${val('obs')}</textarea></div>
<div class="trap" aria-hidden="true"><label for="site">Não preencha</label><input type="text" id="site" name="site" tabindex="-1" autocomplete="off"></div>
<button type="submit" class="b main">Mandar pedido</button>
<p class="hint">O horário só fica marcado quando ${name} confirmar. Seu nome e WhatsApp vão só para ${name} e são apagados depois da resposta.</p>
<a class="b" href="${escapeHtml(context.url || '.')}/">Voltar</a>
</form>
</main>
${footer(context)}`, context)
}

/** Pedido enviado. */
export function renderBookingSent(page: PublicPage, context: Omit<PageContext, 'photo' | 'days'> & { at: TimeParts }): string {
  const name = escapeHtml(page.name)
  return document(`<title>Pedido enviado - ${name}</title>\n<meta name="robots" content="noindex">`, `<main class="sent">
<h1>Pedido enviado</h1>
<p>${name} recebeu o seu pedido para ${escapeHtml(`${context.at.longWeekday}, ${context.at.date}, às ${context.at.time}`)} e vai confirmar pelo WhatsApp.</p>
<p>O horário só fica marcado depois da confirmação.</p>
<a class="b" href="${escapeHtml(context.url || '.')}/">Voltar para a página</a>
</main>
${footer(context)}`, context)
}

const capitalizeFirst = (text: string) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)

/** Endereço sem página, ou página fora do ar. */
export function renderMissing(assets: string): string {
  return document('<title>Página não encontrada</title>\n<meta name="robots" content="noindex">', `<main class="none">
<h1>Página não encontrada</h1>
<p>Confira o endereço. A página pode ter mudado ou estar fora do ar.</p>
</main>`, { assets })
}
