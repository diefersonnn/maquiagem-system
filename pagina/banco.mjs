/**
 * Banco das páginas (Cloudflare D1), separado do Firestore: as visitas não gastam a cota da agenda.
 * Guarda só o que é público. Cada espaço tem uma página, e cada endereço, um espaço.
 */
import { UserError } from '../cobranca/erro.mjs'

const TABLE = `CREATE TABLE IF NOT EXISTS pages (
  slug TEXT PRIMARY KEY,
  space TEXT NOT NULL UNIQUE,
  content TEXT NOT NULL,
  photo TEXT,
  online INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
)`

/** Horários livres de cada espaço: só dia e hora, nunca nome de ninguém. */
const TIMES_TABLE = `CREATE TABLE IF NOT EXISTS free_times (
  space TEXT PRIMARY KEY,
  times TEXT NOT NULL,
  updated_at INTEGER NOT NULL
)`

/** Uma vez a cada vez que o servidor liga. É o que dispensa criar as tabelas à mão. */
const ready = new WeakMap()
async function open(db) {
  if (!ready.has(db)) {
    ready.set(db, (async () => {
      await db.prepare(TABLE).run()
      await db.prepare(TIMES_TABLE).run()
    })().catch(err => { ready.delete(db); throw err }))
  }
  await ready.get(db)
  return db
}

const toPage = row => row && { ...JSON.parse(row.content), slug: row.slug, online: row.online === 1, updatedAt: row.updated_at }

/** Página no ar, sem a foto. Lê uma linha só. */
export async function publicPage(db, slug) {
  const row = await (await open(db))
    .prepare('SELECT slug, space, content, online, updated_at, photo IS NOT NULL AS has_photo FROM pages WHERE slug = ? AND online = 1').bind(slug).first()
  return row && { ...toPage(row), space: row.space, hasPhoto: row.has_photo === 1 }
}

export async function publicPhoto(db, slug) {
  return (await (await open(db)).prepare('SELECT photo FROM pages WHERE slug = ? AND online = 1').bind(slug).first())?.photo ?? null
}

/** Página de um espaço, no ar ou não, com a foto. */
export async function pageOfSpace(db, space) {
  const row = await (await open(db)).prepare('SELECT * FROM pages WHERE space = ?').bind(space).first()
  return row && { ...toPage(row), photo: row.photo }
}

/** Grava e põe no ar. photo: undefined mantém a atual, e null tira. */
export async function publish(db, space, { slug, ...content }, photo, now) {
  try {
    await (await open(db)).prepare(`INSERT INTO pages (slug, space, content, photo, online, updated_at) VALUES (?1, ?2, ?3, ?4, 1, ?5)
      ON CONFLICT (space) DO UPDATE SET slug = ?1, content = ?3, photo = CASE WHEN ?6 = 1 THEN photo ELSE ?4 END, online = 1, updated_at = ?5`)
      .bind(slug, space, JSON.stringify(content), photo ?? null, now, photo === undefined ? 1 : 0).run()
  } catch (err) {
    // O banco não deixa dois espaços com o mesmo endereço, mesmo que publiquem juntos
    if (/UNIQUE constraint failed: pages\.slug/.test(err.message)) throw new UserError(409, 'Esse endereço já está em uso. Escolha outro.')
    throw err
  }
}

/** Tira do ar sem apagar: o endereço continua reservado para o espaço. */
export async function takeOffline(db, space) {
  await (await open(db)).prepare('UPDATE pages SET online = 0 WHERE space = ?').bind(space).run()
}

/** Troca os horários livres do espaço pela lista nova. */
export async function saveTimes(db, space, times, now) {
  await (await open(db)).prepare(`INSERT INTO free_times (space, times, updated_at) VALUES (?1, ?2, ?3)
    ON CONFLICT (space) DO UPDATE SET times = ?2, updated_at = ?3`).bind(space, JSON.stringify(times), now).run()
}

export async function timesOf(db, space) {
  const row = await (await open(db)).prepare('SELECT times FROM free_times WHERE space = ?').bind(space).first()
  return row ? JSON.parse(row.times) : []
}
