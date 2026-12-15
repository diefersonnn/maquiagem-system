/**
 * Prepara um computador para trabalhar no projeto: node preparar.mjs
 *
 * Confere o que precisa estar instalado, cria o frontend/.env.local com o texto guardado no cofre
 * de senhas e instala as dependências. Pode rodar de novo quando quiser: nunca troca um .env.local
 * que já existe e não se conecta a nenhum banco.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import util from 'node:util'
import { buildProblems, REAL_PROJECTS } from './frontend/env-check.mjs'

const path = file => fileURLToPath(new URL(file, import.meta.url))
const ENV_FILE = path('frontend/.env.local')
const todo = []

const ok = text => console.log(`  ok      ${text}`)
const missing = (text, fix) => {
  console.log(`  falta   ${text}`)
  todo.push(fix)
}
const output = (command, args) => {
  const run = spawnSync(command, args, { encoding: 'utf8', cwd: path('.') })
  return run.error ? null : `${run.stdout}${run.stderr}`.trim()
}

function checkPrograms() {
  console.log('\nProgramas')
  const wanted = readFileSync(path('.nvmrc'), 'utf8').trim()
  if (process.versions.node.split('.')[0] !== wanted) {
    console.log(`  falta   Node ${wanted} (aqui é o ${process.versions.node})`)
    console.log(`\nInstale o Node ${wanted} (https://nodejs.org), abra um terminal novo e rode de novo.`)
    process.exit(1)
  }
  ok(`Node ${process.versions.node}`)

  const java = Number(output('java', ['-version'])?.match(/version "(\d+)/)?.[1] ?? 0)
  if (java >= 21) ok(`Java ${java}`)
  else missing('Java 21, usado só nos testes das regras e no ensaio da migração',
    'Instale o Java 21 (no Windows: winget install EclipseAdoptium.Temurin.21.JDK) e abra um terminal novo.')

  if (output('git', ['config', 'user.name']) && output('git', ['config', 'user.email'])) ok('nome e e-mail do Git')
  else missing('nome e e-mail do Git',
    'Configure o Git com os mesmos dados dos outros commits: git config --global user.name "..." e user.email "..."')
}

/** Por que este texto não serve para o computador, ou null se estiver certo. */
function envProblem(text) {
  const env = util.parseEnv(text)
  if (REAL_PROJECTS.includes(env.NEXT_PUBLIC_FIREBASE_PROJECT_ID)) {
    return `Ele aponta para um BANCO REAL (${env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}). Use o do projeto de testes.`
  }
  return buildProblems(env)[0] ?? null
}

/** Lê o que for colado no terminal até uma linha vazia. */
async function readPasted() {
  const lines = []
  for await (const line of createInterface({ input: process.stdin })) {
    if (!line.trim() && lines.length > 0) break
    if (line.trim()) lines.push(line.trim())
  }
  return lines.join('\n')
}

async function prepareEnv() {
  console.log('\nConfiguração (frontend/.env.local)')
  if (existsSync(ENV_FILE)) {
    const problem = envProblem(readFileSync(ENV_FILE, 'utf8'))
    if (!problem) return ok('já existe e usa o projeto de testes')
    return missing('o arquivo que já existe tem um problema', `Corrija o frontend/.env.local. ${problem}`)
  }

  console.log('  Cole aqui o texto do .env.local guardado no cofre de senhas e aperte Enter duas vezes.')
  console.log('  Para deixar para depois, só aperte Ctrl+C.\n')
  const text = await readPasted()
  const problem = text ? envProblem(text) : 'Nada foi colado.'
  if (problem) return missing('nada foi salvo', `Rode de novo com o texto certo do .env.local. ${problem}`)
  writeFileSync(ENV_FILE, `${text}\n`, { flag: 'wx' }) // "wx" nunca escreve por cima
  ok('criado, usando o projeto de testes')
}

function install(folder) {
  const lock = path(`${folder}/package-lock.json`), installed = path(`${folder}/node_modules/.package-lock.json`)
  if (existsSync(installed) && statSync(installed).mtimeMs >= statSync(lock).mtimeMs) return ok(`${folder} já está em dia`)
  console.log(`  instalando ${folder}...`)
  const run = spawnSync('npm ci --no-audit --no-fund --loglevel=error', { cwd: path(folder), stdio: 'inherit', shell: true })
  if (run.status === 0) ok(folder)
  else missing(`${folder}: a instalação falhou`, `Veja o erro acima e rode "npm ci" dentro de ${folder}/.`)
}

checkPrograms()
await prepareEnv()
console.log('\nDependências')
install('frontend')
install('tools')

if (todo.length > 0) {
  console.log('\nAinda falta:')
  for (const item of todo) console.log(`  - ${item}`)
  process.exitCode = 1
} else {
  console.log('\nTudo pronto. Para abrir o app: cd frontend, npm run dev e http://localhost:3000')
}
process.stdin.destroy()
