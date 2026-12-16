import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { configProblems, DOCUMENTS, fill, pages, pageValues } from './build.mjs'

const OWNER = {
  RESPONSAVEL_NOME: 'Pessoa de Exemplo',
  RESPONSAVEL_DOCUMENTO: '000.000.001-91',
  RESPONSAVEL_ENDERECO: 'Rua Exemplo, 1, Vila Exemplo - SP, 00000-000',
  RESPONSAVEL_EMAIL: 'contato@exemplo.com.br',
}
const ok = { INSTAGRAM: 'conta.exemplo', APP_URL: 'https://app.exemplo.com.br', SITE_URL: 'https://exemplo.com.br', OWNER }
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const sources = ['index.html', 'documento.html', ...Object.keys(DOCUMENTS).map(name => `textos/${name}.html`)].map(read)

test('o site só vai ao ar com tudo preenchido', () => {
  const empty = Object.fromEntries(Object.keys(OWNER).map(key => [key, '']))
  assert.deepEqual(configProblems(ok), [])
  assert.equal(configProblems({ INSTAGRAM: '', APP_URL: '', SITE_URL: '', OWNER: empty }).length, 7)
  assert.equal(configProblems({ ...ok, INSTAGRAM: '@conta' }).length, 1)
  assert.equal(configProblems({ ...ok, SITE_URL: 'https://exemplo.com.br/' }).length, 1)
  assert.equal(configProblems({ ...ok, OWNER: { ...OWNER, RESPONSAVEL_DOCUMENTO: '123' } }).length, 1)
  assert.equal(configProblems({ ...ok, OWNER: { ...OWNER, RESPONSAVEL_EMAIL: 'sem arroba' } }).length, 1)
})

test('o aviso do que falta não mostra os dados pessoais', () => {
  const problems = configProblems({ ...ok, OWNER: { ...OWNER, RESPONSAVEL_DOCUMENTO: '123456', RESPONSAVEL_EMAIL: 'segredo' } }).join()
  assert.doesNotMatch(problems, /123456|segredo/)
})

test('preenche todos os campos e recusa um desconhecido', () => {
  const site = pages(ok)
  assert.deepEqual(Object.keys(site), ['index.html', 'termos.html', 'privacidade.html'])
  for (const html of Object.values(site)) {
    assert.doesNotMatch(html, /\{\{|undefined|NaN/)
    assert.match(html, /href="\/termos"/)
    assert.match(html, /href="\/privacidade"/)
    // Exigência do Decreto 7.962/2013
    for (const value of ['Pessoa de Exemplo', 'CPF 000.000.001-91', OWNER.RESPONSAVEL_ENDERECO, 'mailto:contato@exemplo.com.br']) assert.ok(html.includes(value))
  }
  assert.match(site['index.html'], /https:\/\/ig\.me\/m\/conta\.exemplo/)
  assert.match(site['termos.html'], /Versão de \d+ de [a-zç]+ de \d{4}/)
  assert.throws(() => fill('{{OUTRO}}', pageValues(ok)))
})

test('com o cadastro fechado, nada leva a ele; aberto, os botões levam', () => {
  const closed = pages({ ...ok, SIGNUP_OPEN: false })['index.html'], open = pages({ ...ok, SIGNUP_OPEN: true })['index.html']
  assert.doesNotMatch(closed, /cadastro"|Testar grátis|Crie a sua conta/)
  assert.match(closed, /Chamar no direct/)
  assert.equal(open.match(/https:\/\/app\.exemplo\.com\.br\/cadastro"/g).length, 3)
  assert.doesNotMatch(open, /Chamar no direct|Receba o seu acesso/)
  for (const html of [closed, open]) assert.doesNotMatch(html, /<!--/)
})

test('o preço é o mesmo do app', () => {
  const { MENSAL, ANUAL, ANUAL_POR_MES } = pageValues(ok)
  assert.deepEqual([MENSAL, ANUAL, ANUAL_POR_MES], ['R$&nbsp;39,90', 'R$&nbsp;418,80', 'R$&nbsp;34,90'])
})

test('os dados do responsável entram como texto, e o CNPJ ganha o nome certo', () => {
  const { RESPONSAVEL, DOCUMENTO } = pageValues({ ...ok, OWNER: { ...OWNER, RESPONSAVEL_NOME: '<b>A & B</b>', RESPONSAVEL_DOCUMENTO: '00.000.000/0001-91' } })
  assert.equal(RESPONSAVEL, '&lt;b&gt;A &amp; B&lt;/b&gt;')
  assert.equal(DOCUMENTO, 'CNPJ 00.000.000/0001-91')
})

test('os textos prometem o mesmo que o app e as regras fazem', () => {
  const support = /SUPPORT_HOURS = (\d+)/.exec(read('../frontend/src/lib/domain/support.ts'))[1]
  for (const name of Object.keys(DOCUMENTS)) assert.ok(read(`textos/${name}.html`).includes(`vale por até ${support} horas`))
})

test('o nome da plataforma vem só do brand.ts, e o texto não tem travessão', () => {
  for (const html of sources) {
    assert.ok(!html.includes(pageValues(ok).NOME))
    assert.doesNotMatch(html, /[–—]/)
  }
})

test('cada texto tem a sua página, com as fontes e os ícones', () => {
  for (const [, path] of sources[1].matchAll(/(?:url\(|href=")\/([\w/.-]+\.\w+)/g)) assert.ok(existsSync(new URL(`public/${path}`, import.meta.url)), path)
})
