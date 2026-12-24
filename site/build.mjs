/**
 * Gera o site em site/out: copia public/ e preenche a página de apresentação, os termos e a privacidade.
 *   node build.mjs           para publicar: para se faltar algo no config.mjs ou nas variáveis
 *   node build.mjs --previa  para ver no computador: aceita o que estiver incompleto
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { PLATFORM_NAME, PLATFORM_TAGLINE } from '../frontend/src/lib/brand.ts'
import { escapeHtml } from '../frontend/src/lib/domain/publicPageHtml.ts'
import { GRACE_DAYS, PLANS, TRIAL_DAYS } from '../frontend/src/lib/domain/subscription.ts'
import { TERMS_VERSION } from '../frontend/src/lib/domain/terms.ts'
import * as config from './config.mjs'

const here = path => new URL(path, import.meta.url)
const read = path => readFileSync(here(path), 'utf8')

/** Cada texto vira uma página: site/textos/termos.html fica em /termos. */
export const DOCUMENTS = { termos: 'Termos de uso', privacidade: 'Política de privacidade' }

/** O que falta para o site ir ao ar. Não mostra os valores: eles são dados pessoais, e isto vai para o registro do build. */
export function configProblems({ INSTAGRAM, APP_URL, SITE_URL, PAGES_URL, OWNER }) {
  const problems = []
  if (!/^[a-z0-9._]{1,30}$/i.test(INSTAGRAM)) problems.push('INSTAGRAM: usuário do Instagram, sem @.')
  if (!/^https:\/\/[^/]+$/.test(APP_URL)) problems.push('APP_URL: endereço do app, com https:// e sem barra no fim.')
  if (!/^https:\/\/[^/]+$/.test(SITE_URL)) problems.push('SITE_URL: endereço desta página, com https:// e sem barra no fim.')
  if (!/^https:\/\/[^/]+$/.test(PAGES_URL)) problems.push('PAGES_URL: endereço do servidor das páginas, com https:// e sem barra no fim.')
  if (!OWNER.RESPONSAVEL_NOME.trim()) problems.push('RESPONSAVEL_NOME (variável): nome completo ou razão social.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(OWNER.RESPONSAVEL_EMAIL.trim())) problems.push('RESPONSAVEL_EMAIL (variável): e-mail de contato.')
  return problems
}

/** Troca cada {{CAMPO}}. Um campo desconhecido é erro, para não ir ao ar assim. */
export function fill(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in values)) throw new Error(`Campo desconhecido: ${key}`)
    return values[key]
  })
}

/** Deixa só o trecho que vale: <!--aberto-->...<!--/aberto--> ou <!--fechado-->...<!--/fechado-->. */
export function pick(template, open) {
  const [keep, drop] = open ? ['aberto', 'fechado'] : ['fechado', 'aberto']
  return template.replace(new RegExp(`<!--${drop}-->[^]*?<!--/${drop}-->`, 'g'), '').replace(new RegExp(`<!--/?${keep}-->`, 'g'), '')
}

/** 418.8 → "R$ 418,80" */
const money = value => `R$&nbsp;${value.toFixed(2).replace('.', ',')}`

/** O que a pessoa digitou nas variáveis entra como texto. Na prévia, o que falta aparece entre colchetes. */
function ownerValues(owner) {
  const text = (key, missing) => escapeHtml(owner[key].trim() || `[${missing}]`)
  return {
    RESPONSAVEL: text('RESPONSAVEL_NOME', 'nome'),
    EMAIL: text('RESPONSAVEL_EMAIL', 'e-mail'),
  }
}

/**
 * O que o Google lê para entender a página (JSON-LD): o nome do site e o app com os preços dos planos.
 * O "<" vira \u003c, para nenhum texto fechar a tag <script> antes da hora.
 */
export function structuredData({ SITE_URL }) {
  const offer = (plan, name) => ({ '@type': 'Offer', name, price: plan.price.toFixed(2), priceCurrency: 'BRL' })
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', name: PLATFORM_NAME, url: `${SITE_URL}/`, inLanguage: 'pt-BR' },
      {
        '@type': 'SoftwareApplication',
        name: PLATFORM_NAME,
        url: `${SITE_URL}/`,
        image: `${SITE_URL}/compartilhar.png`,
        description: 'Agenda, ficha de clientes e caixa para maquiadoras e esteticistas, no celular e no computador.',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Android, iOS, Windows, macOS',
        inLanguage: 'pt-BR',
        offers: [offer(PLANS.mensal, 'Plano mensal'), offer(PLANS.anual, 'Plano anual')],
      },
    ],
  }
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

export function pageValues({ INSTAGRAM, APP_URL, SITE_URL, OWNER }) {
  return {
    DADOS: structuredData({ SITE_URL }),
    NOME: PLATFORM_NAME,
    FRASE: PLATFORM_TAGLINE,
    LETRA: PLATFORM_NAME[0],
    APP: APP_URL,
    DIRECT: `https://ig.me/m/${INSTAGRAM}`,
    INSTAGRAM: `https://www.instagram.com/${INSTAGRAM}`,
    SITE: SITE_URL,
    VERSAO: new Date(`${TERMS_VERSION}T12:00:00Z`).toLocaleDateString('pt-BR', { dateStyle: 'long', timeZone: 'UTC' }),
    DIAS_TESTE: String(TRIAL_DAYS),
    TOLERANCIA: String(GRACE_DAYS),
    MENSAL: money(PLANS.mensal.price),
    ANUAL: money(PLANS.anual.price),
    ANUAL_POR_MES: money(PLANS.anual.price / PLANS.anual.months),
    ...ownerValues(OWNER),
  }
}

/** Nome do arquivo e conteúdo de cada página. */
export function pages(config) {
  const values = pageValues(config)
  return {
    'index.html': fill(pick(read('index.html'), config.SIGNUP_OPEN), values),
    ...Object.fromEntries(Object.entries(DOCUMENTS).map(([name, title]) => [`${name}.html`, fill(read('documento.html'), {
      ...values, TITULO: title, PAGINA: name, TEXTO: fill(read(`textos/${name}.html`), values),
    })])),
  }
}

/**
 * Arquivos para os buscadores: o mapa do site e o robots.txt, que aponta para ele e para o mapa das páginas das
 * profissionais (gerado pelo servidor das páginas, só com quem está no ar e não pediu para ficar fora da busca).
 */
export function searchFiles({ SITE_URL, PAGES_URL }) {
  const urls = ['/', ...Object.keys(DOCUMENTS).map(name => `/${name}`)]
  return {
    'sitemap.xml': `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(path => `<url><loc>${SITE_URL}${path}</loc></url>`).join('\n')}
</urlset>
`,
    'robots.txt': `User-agent: *
Allow: /

Sitemap: ${SITE_URL}/sitemap.xml
Sitemap: ${PAGES_URL}/sitemap.xml
`,
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = configProblems(config)
  if (problems.length > 0 && !process.argv.includes('--previa')) {
    console.error(`Build interrompido. Preencha o site/config.mjs e as variáveis de build:\n- ${problems.join('\n- ')}`)
    process.exit(1)
  }
  rmSync(here('out'), { recursive: true, force: true })
  mkdirSync(here('out'))
  cpSync(here('public'), here('out'), { recursive: true })
  for (const [name, text] of Object.entries({ ...pages(config), ...searchFiles(config) })) writeFileSync(here(`out/${name}`), text)
  console.log(`Site gerado em site/out${problems.length > 0 ? ' (prévia, não publique)' : ''}`)
}
