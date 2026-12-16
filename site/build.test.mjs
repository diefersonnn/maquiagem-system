import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { configProblems, fill, pageValues } from './build.mjs'

const ok = { INSTAGRAM: 'conta.exemplo', APP_URL: 'https://app.exemplo.com.br', SITE_URL: 'https://exemplo.com.br' }
const html = readFileSync(new URL('index.html', import.meta.url), 'utf8')

test('a página só vai ao ar com tudo preenchido', () => {
  assert.deepEqual(configProblems(ok), [])
  assert.equal(configProblems({ INSTAGRAM: '', APP_URL: '', SITE_URL: '' }).length, 3)
  assert.equal(configProblems({ ...ok, INSTAGRAM: '@conta' }).length, 1)
  assert.equal(configProblems({ ...ok, SITE_URL: 'https://exemplo.com.br/' }).length, 1)
})

test('preenche todos os campos e recusa um desconhecido', () => {
  const page = fill(html, pageValues(ok))
  assert.doesNotMatch(page, /\{\{/)
  assert.match(page, /https:\/\/ig\.me\/m\/conta\.exemplo/)
  assert.throws(() => fill('{{OUTRO}}', pageValues(ok)))
})

test('o nome da plataforma vem só do brand.ts, e o texto não tem travessão', () => {
  assert.ok(!html.includes(pageValues(ok).NOME))
  assert.doesNotMatch(html, /[\u2013\u2014]/)
})
