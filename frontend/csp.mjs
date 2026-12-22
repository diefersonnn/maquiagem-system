// Depois do "next build": grava a política de segurança (CSP) em cada página de out/.
// As contas ficam em src/lib/domain/csp.ts, com testes.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { protectPage } from './src/lib/domain/csp.ts'

function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return entry.name === '_next' ? [] : htmlFiles(path)
    return entry.name.endsWith('.html') ? [path] : []
  })
}

const files = htmlFiles('out')
if (files.length === 0) throw new Error('Nenhuma página em out/: rode o build antes.')
for (const file of files) writeFileSync(file, protectPage(readFileSync(file, 'utf8'), process.env))
console.log(`Política de segurança gravada em ${files.length} páginas.`)
