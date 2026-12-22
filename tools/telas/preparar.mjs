// Antes dos testes de tela: cria no emulador uma conta fictícia com o espaço de exemplo.
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { readFile } from 'node:fs/promises'
import { exampleBackup } from '../exemplo.mjs'
import { migrate, readBackup } from '../migracao.mjs'

export const PROJECT = 'demo-blush'
/** Conta recém-aprovada: espaço sem nada, como sai da aprovação do suporte */
export const NOVA = { email: 'nova@exemplo.test', password: 'senha-de-teste-123', name: 'Pessoa Nova', tenantName: 'Espaço Novo' }
export const CONTA = { email: 'profissional@exemplo.test', password: 'senha-de-teste-123', name: 'Profissional Exemplo', tenantName: 'Estúdio Exemplo' }

export default async function preparar() {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Rode pelo "npm run telas": os testes de tela só usam o emulador.')
  }
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' })
  // As regras de verdade, as mesmas do banco no ar
  const rules = await readFile(new URL('../../firestore.rules', import.meta.url), 'utf8')
  const loaded = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT}:securityRules`, {
    method: 'PUT', body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: rules }] } }),
  })
  if (!loaded.ok) throw new Error(`O emulador recusou as regras: ${await loaded.text()}`)
  await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' })

  const app = initializeApp({ projectId: PROJECT }, 'telas')
  try {
    const user = await getAuth(app).createUser({ email: CONTA.email, password: CONTA.password, emailVerified: true, displayName: CONTA.name })
    const result = await migrate(getFirestore(app), user.uid, readBackup(exampleBackup(new Date())), {
      email: CONTA.email, name: CONTA.name, tenantName: CONTA.tenantName, type: 'maquiagem',
    })
    if (result.action !== 'copied') throw new Error(`O espaço de exemplo não foi criado: ${result.reason ?? result.action}`)

    const nova = await getAuth(app).createUser({ email: NOVA.email, password: NOVA.password, emailVerified: true, displayName: NOVA.name })
    const db = getFirestore(app)
    await db.doc(`tenants/${nova.uid}`).create({ name: NOVA.tenantName, type: 'maquiagem', createdAt: FieldValue.serverTimestamp() })
    await db.doc(`users/${nova.uid}`).create({ role: 'admin', tenantId: nova.uid, nome: NOVA.name, email: NOVA.email })
  } finally {
    await deleteApp(app)
  }
}
