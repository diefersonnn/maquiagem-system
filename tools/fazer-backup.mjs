/**
 * Backup do banco inteiro numa pasta deste computador. Uso e exemplos no README, em "Backup do banco inteiro".
 * Só lê o banco: nada é gravado lá.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { cert, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { estimateReads, MAX_READS, readAll } from './backup-geral.mjs'

const HELP = `
Uso: node fazer-backup.mjs --projeto <id> --chave <arquivo> --pasta <pasta>

  --projeto <id>       projeto Firebase (por exemplo, blush-producao)
  --chave <arquivo>    chave da conta de serviço desse projeto
  --pasta <pasta>      onde salvar, FORA do repositório (por exemplo, D:\\Backups\\Blush)

Cria dentro da pasta uma subpasta com a data, com contas.json e um arquivo por espaço.
`

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)))
const stamp = date => date.toISOString().slice(0, 16).replace('T', '_').replace(':', 'h')

function parseOptions() {
  const { values } = parseArgs({
    options: { projeto: { type: 'string' }, chave: { type: 'string' }, pasta: { type: 'string' }, ajuda: { type: 'boolean' } },
  })
  const missing = ['projeto', 'chave', 'pasta'].filter(name => !values[name]?.trim())
  if (missing.length > 0) throw new Error(`Faltam opções: ${missing.map(n => `--${n}`).join(', ')}.`)
  // O repositório é público: dados de verdade nunca entram nele
  const inside = !relative(REPO, resolve(values.pasta)).startsWith('..')
  if (inside) throw new Error('Escolha uma pasta fora do repositório: ele é público.')
  return values
}

async function main() {
  if (process.argv.length <= 2 || process.argv.includes('--ajuda')) return console.log(HELP)
  if (process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Há um emulador configurado neste terminal. Abra outro terminal.')
  const options = parseOptions()
  const key = JSON.parse(readFileSync(options.chave, 'utf8'))
  if (key.project_id !== options.projeto) throw new Error(`A chave é do projeto ${key.project_id}, e não de ${options.projeto}.`)
  const db = getFirestore(initializeApp({ credential: cert(key), projectId: options.projeto }))

  const { docs, reads } = await estimateReads(db)
  console.log(`\n${docs} documentos, cerca de ${reads} leituras da cota grátis de 50 mil por dia.`)
  if (reads > MAX_READS) throw new Error(`Passa de ${MAX_READS} leituras: o app ficaria sem cota hoje. Fale com o desenvolvedor.`)

  const now = new Date()
  const { accounts, spaces } = await readAll(db, options.projeto, now)
  const folder = join(resolve(options.pasta), `${options.projeto}-${stamp(now)}`)
  mkdirSync(join(folder, 'espacos'), { recursive: true })
  writeFileSync(join(folder, 'contas.json'), JSON.stringify(accounts, null, 2))
  for (const space of spaces) writeFileSync(join(folder, 'espacos', `${space.tenantId}.json`), JSON.stringify(space, null, 2))

  console.log(`  contas ........... ${Object.keys(accounts.users).length}`)
  console.log(`  pedidos .......... ${Object.keys(accounts.signupRequests).length}`)
  console.log(`  espaços .......... ${spaces.length}`)
  console.log(`\nBackup salvo em ${folder}`)
  console.log('Guarde uma cópia em outro lugar (pendrive ou Google Drive). Ela tem dados pessoais: não compartilhe.')
}

main().catch(err => {
  console.error(`\nParou: ${err.message}`)
  process.exitCode = 1
})
