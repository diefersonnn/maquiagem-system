/**
 * Gera a página de apresentação em site/out: copia public/ e preenche o index.html.
 *   node build.mjs           para publicar: para se faltar algo no config.mjs
 *   node build.mjs --previa  para ver no computador: aceita o config.mjs incompleto
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { PLATFORM_NAME, PLATFORM_TAGLINE } from '../frontend/src/lib/brand.ts'
import * as config from './config.mjs'

const here = path => new URL(path, import.meta.url)

/** O que falta no config.mjs para a página ir ao ar. */
export function configProblems({ INSTAGRAM, APP_URL, SITE_URL }) {
  const problems = []
  if (!/^[a-z0-9._]{1,30}$/i.test(INSTAGRAM)) problems.push('INSTAGRAM: usuário do Instagram, sem @.')
  if (!/^https:\/\/[^/]+$/.test(APP_URL)) problems.push('APP_URL: endereço do app, com https:// e sem barra no fim.')
  if (!/^https:\/\/[^/]+$/.test(SITE_URL)) problems.push('SITE_URL: endereço desta página, com https:// e sem barra no fim.')
  return problems
}

/** Troca cada {{CAMPO}}. Um campo desconhecido é erro, para não ir ao ar assim. */
export function fill(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in values)) throw new Error(`Campo desconhecido no index.html: ${key}`)
    return values[key]
  })
}

export function pageValues({ INSTAGRAM, APP_URL, SITE_URL }) {
  return {
    NOME: PLATFORM_NAME,
    FRASE: PLATFORM_TAGLINE,
    LETRA: PLATFORM_NAME[0],
    APP: APP_URL,
    DIRECT: `https://ig.me/m/${INSTAGRAM}`,
    INSTAGRAM: `https://www.instagram.com/${INSTAGRAM}`,
    SITE: SITE_URL,
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = configProblems(config)
  if (problems.length > 0 && !process.argv.includes('--previa')) {
    console.error(`Build interrompido. Preencha o site/config.mjs:\n- ${problems.join('\n- ')}`)
    process.exit(1)
  }
  rmSync(here('out'), { recursive: true, force: true })
  mkdirSync(here('out'))
  cpSync(here('public'), here('out'), { recursive: true })
  writeFileSync(here('out/index.html'), fill(readFileSync(here('index.html'), 'utf8'), pageValues(config)))
  console.log(`Página gerada em site/out${problems.length > 0 ? ' (prévia, não publique)' : ''}`)
}
