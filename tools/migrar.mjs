/**
 * Copia um backup do Blush para o espaço de uma conta. Uso e exemplos no README, em "Migração".
 * Sem --gravar, só confere e mostra o que faria.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { cert, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { exampleBackup } from './exemplo.mjs'
import {
  brokenLinks, countDocs, decide, decideRestore, MAX_DOCS, migrate, readBackup, readTarget, refusal, restore, summarize, TENANT_TYPES,
} from './migracao.mjs'

const HELP = `
Uso: node migrar.mjs [opções]

  --backup <arquivo>   arquivo .json do botão "Baixar backup"
  --exemplo            usa um backup fictício no lugar do arquivo
  --ensaio             faz a migração inteira num banco temporário deste computador (pede Java 21)

Para um projeto Firebase de verdade:
  --projeto <id>       projeto de destino
  --chave <arquivo>    chave da conta de serviço desse projeto
  --email <e-mail>     conta que vai receber o espaço (já criada no Authentication)
  --nome <nome>        nome da pessoa
  --espaco <nome>      nome do espaço (do negócio)
  --tipo <tipo>        ${TENANT_TYPES.join(' ou ')} (padrão: maquiagem)
  --gravar             grava de verdade; sem isto, só confere

  --restaurar          para uma conta que JÁ usa o app: recria só os registros que o backup tem e o espaço
                       perdeu. Nunca muda nem apaga o que está lá. Pede --projeto, --chave e --email
`

const REHEARSAL_PROJECT = 'demo-blush'
const REHEARSAL_ACCOUNT = { email: 'ensaio@exemplo.com', name: 'Ensaio', tenantName: 'Ensaio' }
const LABELS = {
  clients: 'Clientes', appointments: 'Atendimentos', financials: 'Lançamentos do Caixa', inventory: 'Compras',
  services: 'Serviços', paymentMethods: 'Formas de pagamento', settings: 'Ajustes', blocks: 'Horários bloqueados',
}

const money = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const line = (label, value) => console.log(`  ${label.padEnd(26, '.')} ${value}`)

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch (err) {
    throw new Error(err.code === 'ENOENT' ? `Não encontrei o arquivo ${file}` : `Não consegui ler ${file}: ${err.message}`)
  }
}

function parseOptions() {
  const { values } = parseArgs({
    options: {
      backup: { type: 'string' }, exemplo: { type: 'boolean' }, ensaio: { type: 'boolean' },
      projeto: { type: 'string' }, chave: { type: 'string' }, email: { type: 'string' }, nome: { type: 'string' },
      espaco: { type: 'string' }, tipo: { type: 'string', default: 'maquiagem' },
      gravar: { type: 'boolean' }, restaurar: { type: 'boolean' }, ajuda: { type: 'boolean' },
    },
  })
  if (!!values.backup === !!values.exemplo) throw new Error('Informe --backup <arquivo> ou --exemplo.')
  if (!TENANT_TYPES.includes(values.tipo)) throw new Error(`--tipo precisa ser ${TENANT_TYPES.join(' ou ')}.`)
  if (values.ensaio && (values.projeto || values.chave || values.gravar)) {
    throw new Error('O ensaio usa um banco temporário: tire --projeto, --chave e --gravar.')
  }
  if (values.restaurar && values.ensaio) throw new Error('--restaurar é para um projeto de verdade: tire --ensaio.')
  const required = values.restaurar ? ['projeto', 'chave', 'email'] : values.gravar ? ['projeto', 'chave', 'email', 'nome', 'espaco'] : values.projeto || values.chave ? ['projeto', 'chave', 'email'] : []
  const missing = required.filter(name => !values[name]?.trim())
  if (missing.length > 0) throw new Error(`Faltam opções: ${missing.map(n => `--${n}`).join(', ')}.`)
  return values
}

function showBackup(backup) {
  const s = summarize(backup.docs)
  console.log(`\nBackup de ${backup.exportedAt.toLocaleString('pt-BR')} (projeto ${backup.projectId})`)
  for (const [name, count] of Object.entries(s.counts)) line(LABELS[name], count)
  line('Total', countDocs(backup.docs))
  line('Entradas no Caixa', money(s.income))
  line('Saídas no Caixa', money(s.expense))
  line('Atendimentos por status', Object.entries(s.byStatus).map(([k, v]) => `${k} ${v}`).join(', ') || '-')

  const broken = brokenLinks(backup.docs)
  if (broken.length > 0) {
    console.log('\nVínculos com registros já apagados (serão copiados como estão):')
    for (const b of broken) line(`${LABELS[b.from]}`, `${b.ids.length} sem ${b.to} (${b.field})`)
  }
}

function showDiff(diff) {
  line('Iguais ao backup', diff.same)
  line('Faltando', diff.missing.length)
  line('Diferentes', diff.different.length)
  line('A mais no destino', diff.extra.length)
}

/** Roda este mesmo script dentro do emulador, que é apagado no fim. */
function startEmulator() {
  const cli = fileURLToPath(new URL('./node_modules/firebase-tools/lib/bin/firebase.js', import.meta.url))
  const self = fileURLToPath(import.meta.url)
  const run = spawnSync(
    process.execPath,
    [cli, 'emulators:exec', '--only', 'firestore,auth', '--project', REHEARSAL_PROJECT, `node "${self}"`],
    {
      cwd: fileURLToPath(new URL('.', import.meta.url)),
      stdio: 'inherit',
      env: { ...process.env, MIGRAR_ARGS: JSON.stringify(process.argv.slice(2)), MIGRAR_CWD: process.cwd() },
    },
  )
  process.exit(run.status ?? 1)
}

async function connect(options) {
  if (options.ensaio) {
    const app = initializeApp({ projectId: REHEARSAL_PROJECT })
    await getAuth(app).createUser({ email: REHEARSAL_ACCOUNT.email, password: 'ensaio-local' })
    return { app, account: { ...REHEARSAL_ACCOUNT, type: options.tipo } }
  }
  const key = readJson(options.chave)
  if (key.project_id !== options.projeto) {
    throw new Error(`A chave é do projeto ${key.project_id}, e não de ${options.projeto}.`)
  }
  const account = { email: options.email, name: options.nome, tenantName: options.espaco, type: options.tipo }
  return { app: initializeApp({ credential: cert(key), projectId: options.projeto }), account }
}

async function restoreSpace(db, uid, backup, write) {
  if (!write) {
    const decision = decideRestore(backup, await readTarget(db, uid), uid)
    showDiff(decision.diff)
    if (decision.action === 'blocked') throw new Error(decision.reason)
    for (const { name, id } of decision.diff.missing.slice(0, 20)) line(LABELS[name] ?? name, id)
    if (decision.diff.missing.length > 20) console.log(`  ... e mais ${decision.diff.missing.length - 20}`)
    return console.log(decision.action === 'nothing'
      ? '\nNão falta nada no espaço. Nada a gravar.'
      : `\nConferência feita, nada foi gravado. Com --gravar, serão recriados ${decision.diff.missing.length} registros.`)
  }
  const result = await restore(db, uid, backup, (done, all) => console.log(`  recriados ${done} de ${all}`))
  showDiff(result.diff)
  if (result.action === 'blocked') throw new Error(result.reason)
  console.log(result.action === 'nothing'
    ? '\nNão faltava nada. Nada foi gravado.'
    : `\nRestauração concluída: ${result.created} registros recriados. O que mudou depois do backup ficou como estava.`)
}

async function main() {
  if (process.env.MIGRAR_ARGS) {
    process.chdir(process.env.MIGRAR_CWD)
    process.argv.push(...JSON.parse(process.env.MIGRAR_ARGS))
  }
  if (process.argv.length <= 2 || process.argv.includes('--ajuda')) return console.log(HELP)
  const options = parseOptions()
  if (options.ensaio && !process.env.FIRESTORE_EMULATOR_HOST) return startEmulator()
  if (!options.ensaio && (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST)) {
    throw new Error('Há um emulador configurado neste terminal. Abra outro terminal ou use --ensaio.')
  }

  const backup = readBackup(options.exemplo ? exampleBackup(new Date(), options.tipo) : readJson(options.backup))
  showBackup(backup)
  const docs = countDocs(backup.docs)
  if (docs > MAX_DOCS) throw new Error(`São ${docs} registros, acima do limite seguro de ${MAX_DOCS} por dia no plano grátis.`)

  const project = options.ensaio ? REHEARSAL_PROJECT : options.projeto
  if (!project) return console.log('\nArquivo conferido. Nada foi gravado.')
  const refused = refusal(backup.projectId, project)
  if (refused) throw new Error(refused)

  const { app, account } = await connect(options)
  const { uid, displayName } = await getAuth(app).getUserByEmail(account.email).catch(err => {
    throw err.code === 'auth/user-not-found' ? new Error(`Não existe conta com este e-mail no projeto ${project}. Crie antes no Authentication.`) : err
  })
  const db = getFirestore(app)

  console.log(`\nDestino: projeto ${project}, espaço ${uid}`)
  if (options.restaurar) return restoreSpace(db, uid, backup, options.gravar)
  if (!options.gravar && !options.ensaio) {
    const decision = decide(backup, await readTarget(db, uid), uid)
    showDiff(decision.diff)
    if (decision.action === 'blocked') throw new Error(decision.reason)
    return console.log(decision.action === 'done'
      ? '\nEsta conta já foi liberada. Não há nada a gravar.'
      : `\nConferência feita, nada foi gravado. Com --gravar, serão criados ${decision.diff.missing.length} registros.`)
  }

  const result = await migrate(db, uid, backup, account, (done, all) => console.log(`  gravados ${done} de ${all}`))
  showDiff(result.diff)
  if (result.action === 'blocked') throw new Error(result.reason)
  if (result.action === 'done') return console.log('\nEsta conta já tinha sido liberada. Nada foi gravado.')
  // É o nome da saudação em Hoje. Sem ele, o app usaria o começo do e-mail
  if (!displayName) await getAuth(app).updateUser(uid, { displayName: account.name })
  console.log(options.ensaio
    ? '\nEnsaio concluído: tudo bateu com o backup. O banco temporário será apagado.'
    : '\nMigração concluída: tudo bateu com o backup e a conta foi liberada.')
}

main().catch(err => {
  console.error(`\nParou: ${err.message}`)
  process.exitCode = 1
})
